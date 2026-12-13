"use client";

import { useEffect, useMemo, useState, type ReactNode, type ClipboardEvent } from "react";
import {
  generateTotp,
  getRemainingSeconds,
  getTimeStep,
  parseTotpInput,
  type ImportError,
  type ParsedEntry,
  type TotpEntry,
} from "@/lib/totp";

type CodeState = { code: string; step: number; error?: string };
type IconName = "shield" | "check" | "copy" | "plus" | "trash" | "clock" | "search" | "info" | "key" | "x";

function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    info: <><circle cx="12" cy="12" r="10"/><path d="M12 11v5M12 7h.01"/></>,
    key: <><circle cx="7" cy="15" r="4"/><path d="m10 12 10-10M15 7l3 3M17 5l3 3"/></>,
    x: <path d="M18 6 6 18M6 6l12 12"/>,
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function CodeCard({
  entry, codeState, now, onCopy, onRemove, copied,
}: {
  entry: TotpEntry;
  codeState: CodeState | undefined;
  now: number | null;
  onCopy: (id: string, code: string) => void;
  onRemove: (id: string) => void;
  copied: boolean;
}) {
  const currentStep = now === null ? -1 : getTimeStep(now, entry.period);
  const valid = !!codeState && codeState.step === currentStep && !codeState.error;
  const otp = valid ? codeState!.code : "";
  const secs = now === null ? entry.period : getRemainingSeconds(now, entry.period);
  const percentage = Math.max(0, Math.min(100, (secs / entry.period) * 100));

  return (
    <article className="otp-card">
      <div className="otp-card-top">
        <div className="account-avatar"><Icon name="key" size={16} /></div>
        <div className="account-title">
          <h3 title={entry.label}>{entry.label}</h3>
        </div>
        <span className={`seconds-badge ${secs <= 5 ? "seconds-danger" : ""}`}>{secs}s</span>
        <button
          type="button"
          className="icon-button remove-button"
          aria-label={`Xóa ${entry.label}`}
          title="Xóa"
          onClick={() => onRemove(entry.id)}
        >
          <Icon name="x" size={15} />
        </button>
      </div>

      <div className="code-row">
        <div
          className={`otp-number ${valid ? "otp-clickable" : "otp-loading"}`}
          aria-label={valid ? `Mã ${otp}` : "Đang tạo mã"}
          title={valid ? "Nhấn để sao chép" : undefined}
          onClick={() => valid && onCopy(entry.id, otp)}
        >
          {codeState?.error ? (
            <span className="code-error">{codeState.error}</span>
          ) : valid ? (
            <>
              <span>{otp.slice(0, Math.ceil(otp.length / 2))}</span>
              <span className="otp-space" />
              <span>{otp.slice(Math.ceil(otp.length / 2))}</span>
            </>
          ) : (
            <span>••• •••</span>
          )}
        </div>
        <button
          className={`copy-button ${copied ? "copied" : ""}`}
          disabled={!valid}
          type="button"
          title="Sao chép"
          aria-label={`Sao chép mã của ${entry.label}`}
          onClick={() => valid && onCopy(entry.id, otp)}
        >
          <Icon name={copied ? "check" : "copy"} size={18} />
        </button>
      </div>

      <div className="otp-progress">
        <div style={{ width: `${percentage}%` }} className={secs <= 5 ? "progress-danger" : ""} />
      </div>

      <div className="secret-row">
        <span className="secret-label">2FA</span>
        <code className="secret-value" title={entry.secret}>{entry.secret}</code>
      </div>
    </article>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [entries, setEntries] = useState<TotpEntry[]>([]);
  const [parseErrors, setParseErrors] = useState<ImportError[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [codes, setCodes] = useState<Record<string, CodeState>>({});
  const [filter, setFilter] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 400);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const stepSignature = now === null ? "" : entries
    .map((entry) => `${entry.id}:${getTimeStep(now, entry.period)}`)
    .join("|");

  useEffect(() => {
    if (!stepSignature || !entries.length) return;
    let active = true;
    const sampleTime = Date.now();
    Promise.all(entries.map(async (entry) => {
      const step = getTimeStep(sampleTime, entry.period);
      try {
        const code = await generateTotp(entry, sampleTime);
        return [entry.id, { code, step }] as const;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Lỗi không xác định";
        return [entry.id, { code: "", step, error: message }] as const;
      }
    })).then((results) => {
      if (active) setCodes(Object.fromEntries(results));
    });
    return () => { active = false; };
  }, [stepSignature, entries]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const filteredEntries = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase("vi");
    if (!query) return entries;
    return entries.filter((entry) =>
      entry.label.toLocaleLowerCase("vi").includes(query) ||
      entry.secret.toLocaleLowerCase("vi").includes(query)
    );
  }, [entries, filter]);

  const mainSeconds = now === null ? 30 : getRemainingSeconds(now, 30);
  const lineCount = input.split(/\r?\n/).filter((line) => line.trim()).length;

  function appendParsed(parsed: ParsedEntry[]): number {
    const existing = new Set(entries.map((entry) => `${entry.label}\u0000${entry.secret}`));
    const fresh = parsed.filter((candidate) => {
      const key = `${candidate.label}\u0000${candidate.secret}`;
      if (existing.has(key)) return false;
      existing.add(key);
      return true;
    });
    if (entries.length + fresh.length > 500) {
      setToast("Tối đa 500 tài khoản.");
      return -1;
    }
    setEntries((previous) => previous.concat(fresh.map((item) => ({ ...item, id: crypto.randomUUID() }))));
    setInput("");
    setParseErrors([]);
    setToast(fresh.length ? `Đã thêm ${fresh.length} mã 2FA` : "Mã 2FA đã tồn tại");
    return fresh.length;
  }

  function addEntries() {
    if (!input.trim()) {
      setToast("Hãy nhập ít nhất một mã 2FA.");
      return;
    }
    const { entries: parsed, errors } = parseTotpInput(input, entries.length + 1);
    setParseErrors(errors);
    if (errors.length) {
      setToast(`Có ${errors.length} dòng chưa hợp lệ.`);
      return;
    }
    appendParsed(parsed);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (input.trim()) return;
    const pasted = event.clipboardData.getData("text");
    if (!pasted.trim()) return;
    const parsed = parseTotpInput(pasted, entries.length + 1);
    if (parsed.errors.length || !parsed.entries.length) return;
    event.preventDefault();
    appendParsed(parsed.entries);
  }

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!input.trim()) {
        const parsed = parseTotpInput(text, entries.length + 1);
        if (!parsed.errors.length && parsed.entries.length) {
          appendParsed(parsed.entries);
          return;
        }
      }
      setInput((previous) => previous.trim() ? `${previous.trimEnd()}\n${text}` : text);
      setParseErrors([]);
    } catch {
      setToast("Hãy nhấn Ctrl+V vào ô nhập.");
    }
  }

  async function copyCode(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setToast("Đã sao chép");
      window.setTimeout(() => setCopiedId((prev) => prev === id ? null : prev), 1800);
    } catch {
      setToast("Không thể sao chép.");
    }
  }

  function clearEntries() {
    if (!entries.length) return;
    if (window.confirm(`Xóa tất cả ${entries.length} mã 2FA?`)) {
      setEntries([]);
      setCodes({});
      setFilter("");
      setToast("Đã xóa tất cả");
    }
  }

  return (
    <div className="page-shell">
      <div className="page-glow page-glow-1" />
      <div className="page-glow page-glow-2" />
      <div className="container">
        <main className="workspace">
          <aside className="import-panel">
            <div className="panel-header">
              <div className="panel-heading">
                <div className="heading-icon"><Icon name="plus" size={18} /></div>
                <h2>Nhập 2FA</h2>
              </div>
              {lineCount > 0 && <span className="line-count">{lineCount} dòng</span>}
            </div>

            <div className="textarea-wrap">
              <textarea
                id="secrets"
                aria-label="Nhập 2FA"
                value={input}
                onChange={(event) => { setInput(event.target.value); setParseErrors([]); }}
                onPaste={handlePaste}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                placeholder={"Nhập hoặc dán 2FA (mỗi dòng 1 mã)\n\nVí dụ:\nJBSWY3DPEHPK3PXP\nGmail | JBSWY3DPEHPK3PXP"}
              />
            </div>

            {parseErrors.length > 0 && (
              <div className="validation-errors" role="alert">
                <strong>Có {parseErrors.length} dòng chưa hợp lệ</strong>
                {parseErrors.slice(0, 6).map((error) => (
                  <p key={error.line}>Dòng {error.line}: {error.message}</p>
                ))}
                {parseErrors.length > 6 && <p>Và {parseErrors.length - 6} dòng khác…</p>}
              </div>
            )}

            <div className="import-actions">
              <button className="primary-button" onClick={addEntries} type="button">
                <Icon name="plus" size={16} /> Thêm 2FA
              </button>
              <button className="secondary-button" type="button" onClick={pasteFromClipboard}>
                <Icon name="copy" size={15} /> Dán
              </button>
            </div>
          </aside>

          <section className="codes-panel">
            <div className="codes-header">
              <div className="panel-heading">
                <div className="heading-icon heading-icon-green"><Icon name="shield" size={18} /></div>
                <h2>Mã Code</h2>
                <span className="active-count">{entries.length}</span>
              </div>
              <div className="global-timer">
                <Icon name="clock" size={15} />
                <b>{mainSeconds}s</b>
                <div className="mini-progress">
                  <div style={{ width: `${(mainSeconds / 30) * 100}%` }} />
                </div>
              </div>
            </div>

            <div className="list-controls">
              <div className="search-wrap">
                <Icon name="search" size={16} />
                <input
                  type="search"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Tìm tài khoản hoặc 2FA..."
                  aria-label="Tìm tài khoản hoặc 2FA"
                />
              </div>
              <button className="clear-button" type="button" onClick={clearEntries} disabled={!entries.length}>
                <Icon name="trash" size={15} /> Xóa tất cả
              </button>
            </div>

            {entries.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon"><Icon name="key" size={30} /></div>
                <h3>Chưa có mã 2FA</h3>
                <p>Nhập hoặc dán mã 2FA ở khung bên trái để lấy code.</p>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="empty-state empty-search">
                <Icon name="search" size={28} />
                <h3>Không tìm thấy</h3>
              </div>
            ) : (
              <div className="otp-grid">
                {filteredEntries.map((entry) => (
                  <CodeCard
                    key={entry.id}
                    entry={entry}
                    codeState={codes[entry.id]}
                    now={now}
                    onCopy={copyCode}
                    onRemove={(id) => {
                      setEntries((previous) => previous.filter((item) => item.id !== id));
                      setCodes((previous) => {
                        const next = { ...previous };
                        delete next[id];
                        return next;
                      });
                    }}
                    copied={copiedId === entry.id}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          <Icon name="info" size={16} />
          {toast}
          <button type="button" aria-label="Đóng thông báo" onClick={() => setToast("")}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
