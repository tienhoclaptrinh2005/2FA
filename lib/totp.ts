/**
 * Browser-only RFC 6238 TOTP. No network requests and no external libraries.
 * Never send secrets to a server, logger, or third-party service.
 */
export type TotpAlgorithm = "SHA-1" | "SHA-256" | "SHA-512";

export interface TotpEntry {
  id: string;
  label: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: number;
  period: number;
}

export type ParsedEntry = Omit<TotpEntry, "id">;
export type ImportError = { line: number; message: string };

export function normalizeSecret(secret: string): string {
  return secret.toUpperCase().replace(/[\s-]/g, "");
}

export function base32ToBytes(secret: string): Uint8Array {
  const clean = normalizeSecret(secret);
  if (!/^[A-Z2-7]+=*$/.test(clean)) {
    throw new Error("Secret Key không đúng định dạng Base32");
  }

  const withoutPadding = clean.replace(/=+$/, "");
  if (withoutPadding.length < 8 || [1, 3, 6].includes(withoutPadding.length % 8)) {
    throw new Error("Secret Key Base32 bị thiếu hoặc sai độ dài");
  }

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const char of withoutPadding) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error("Ký tự Secret Key không hợp lệ");
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }

  if (bits > 0 && buffer !== 0) {
    throw new Error("Dữ liệu Base32 có các bit cuối không hợp lệ");
  }
  return Uint8Array.from(bytes);
}

export function parseTotpLine(line: string, index: number): ParsedEntry {
  const text = line.trim();
  if (!text) throw new Error("Dòng trống");

  if (/^otpauth:\/\//i.test(text)) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      throw new Error("Đường dẫn otpauth:// không hợp lệ");
    }
    if (url.protocol !== "otpauth:" || url.hostname.toLowerCase() !== "totp") {
      throw new Error("Chỉ hỗ trợ otpauth://totp, không hỗ trợ HOTP");
    }
    const secret = url.searchParams.get("secret") || "";
    base32ToBytes(secret);

    const rawAlgorithm = (url.searchParams.get("algorithm") || "SHA1")
      .toUpperCase().replace(/[^A-Z0-9]/g, "");
    const algorithms: Record<string, TotpAlgorithm> = {
      SHA1: "SHA-1", SHA256: "SHA-256", SHA512: "SHA-512",
    };
    if (!algorithms[rawAlgorithm]) throw new Error("Thuật toán TOTP không hỗ trợ");

    const digits = Number(url.searchParams.get("digits") || "6");
    const period = Number(url.searchParams.get("period") || "30");
    if (!Number.isInteger(digits) || digits < 6 || digits > 8) {
      throw new Error("Chỉ hỗ trợ mã từ 6 đến 8 chữ số");
    }
    if (!Number.isInteger(period) || period < 10 || period > 300) {
      throw new Error("Chu kỳ mã cần nằm trong 10–300 giây");
    }

    const pathLabel = decodeURIComponent(url.pathname.replace(/^\//, ""));
    const separator = pathLabel.indexOf(":");
    const account = separator >= 0 ? pathLabel.slice(separator + 1) : pathLabel;
    const service = url.searchParams.get("issuer") ||
      (separator >= 0 ? pathLabel.slice(0, separator) : "");
    const label = [service, account].filter(Boolean).join(" · ") ||
      `Tài khoản ${String(index).padStart(2, "0")}`;

    return { label, secret: normalizeSecret(secret).replace(/=+$/, ""), algorithm: algorithms[rawAlgorithm], digits, period };
  }

  const separator = text.indexOf("|");
  const label = separator >= 0 ? text.slice(0, separator).trim() :
    `Tài khoản ${String(index).padStart(2, "0")}`;
  const secret = separator >= 0 ? text.slice(separator + 1).trim() : text;
  base32ToBytes(secret);
  if (!label) throw new Error("Thiếu tên trước dấu |");
  return {
    label,
    secret: normalizeSecret(secret).replace(/=+$/, ""),
    algorithm: "SHA-1",
    digits: 6,
    period: 30,
  };
}

export function parseTotpInput(input: string, startingIndex = 1): {
  entries: ParsedEntry[];
  errors: ImportError[];
} {
  const entries: ParsedEntry[] = [];
  const errors: ImportError[] = [];
  input.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    try {
      entries.push(parseTotpLine(line, startingIndex + entries.length));
    } catch (error) {
      errors.push({ line: i + 1, message: error instanceof Error ? error.message : "Không hợp lệ" });
    }
  });
  return { entries, errors };
}

export function getTimeStep(timeMs: number, period: number): number {
  return Math.floor(timeMs / (period * 1000));
}

export function getRemainingSeconds(timeMs: number, period: number): number {
  return Math.max(1, Math.ceil((period * 1000 - (timeMs % (period * 1000))) / 1000));
}

export async function generateTotp(
  entry: Pick<TotpEntry, "secret" | "algorithm" | "digits" | "period">,
  timeMs: number = Date.now()
): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Trình duyệt cần HTTPS để tạo TOTP an toàn");
  }
  const keyData = base32ToBytes(entry.secret);
  const key = await crypto.subtle.importKey(
    "raw", keyData as BufferSource,
    { name: "HMAC", hash: entry.algorithm }, false, ["sign"]
  );

  let counter = BigInt(getTimeStep(timeMs, entry.period));
  const message = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    message[i] = Number(counter & 255n);
    counter >>= 8n;
  }

  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  const offset = signature[signature.length - 1] & 15;
  const binary = ((signature[offset] & 127) << 24) |
    ((signature[offset + 1] & 255) << 16) |
    ((signature[offset + 2] & 255) << 8) |
    (signature[offset + 3] & 255);

  return String(binary % 10 ** entry.digits).padStart(entry.digits, "0");
}
