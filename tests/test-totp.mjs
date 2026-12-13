// Run: node tests/test-totp.mjs (uses tsc available in node_modules/.bin)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'totp-rfc-'));
try {
  const localTsc = process.platform === 'win32' ? 'node_modules/.bin/tsc.cmd' : 'node_modules/.bin/tsc';
  const tsc = existsSync(localTsc) ? localTsc : 'tsc';
  execFileSync(tsc, ['lib/totp.ts', '--target', 'ES2022', '--lib', 'ES2022,DOM', '--module', 'ES2022', '--skipLibCheck', '--outDir', dir], { cwd: process.cwd(), stdio: 'inherit' });
  const { generateTotp, parseTotpInput } = await import(pathToFileURL(join(dir, 'totp.js')).href);
  const vectors = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1111111111, '14050471', '67062674', '99943326'],
    [1234567890, '89005924', '91819424', '93441116'],
    [2000000000, '69279037', '90698825', '38618901'],
    [20000000000, '65353130', '77737706', '47863826'],
  ];
  const toBase32 = (text) => {
    const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';const source=Buffer.from(text,'utf8');let num=0,bits=0,out='';
    for(const b of source){ num=(num<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=abc[(num>>>bits)&31];num&=(1<<bits)-1;} }
    if(bits)out+=abc[(num<<(5-bits))&31];return out;
  };
  let count = 0;
  for (const [time,sha1,sha256,sha512] of vectors) {
    for (const [algorithm, expected, length] of [['SHA-1',sha1,20],['SHA-256',sha256,32],['SHA-512',sha512,64]]) {
      const secret=toBase32('1234567890'.repeat(7).slice(0,length));
      const actual=await generateTotp({secret,algorithm,digits:8,period:30},time*1000);
      if (actual!==expected)throw new Error(`${time} ${algorithm}: expected ${expected}, got ${actual}`);
      count++;
    }
  }
  const result=parseTotpInput('Test | JBSWY3DPEHPK3PXP\notpauth://totp/Gmail:alice?secret=JBSWY3DPEHPK3PXP&issuer=Gmail');
  if(result.errors.length || result.entries.length!==2)throw new Error('Input parsing failed');
  const sixDigit=await generateTotp({secret:toBase32('12345678901234567890'),algorithm:'SHA-1',digits:6,period:30},59000);
  if(sixDigit!=='287082')throw new Error(`6-digit test failed: ${sixDigit}`);
  const hundred=parseTotpInput(Array.from({length:100},(_,i)=>`Account ${i+1} | JBSWY3DPEHPK3PXP`).join('\n'));
  if(hundred.errors.length || hundred.entries.length !== 100)throw new Error('100-account parser test failed');
  console.log(`PASS: ${count} RFC 6238 vectors + 6-digit test + 100 accounts`);
} finally { rmSync(dir,{recursive:true,force:true}); }
