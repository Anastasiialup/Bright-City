import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;

export function newTotpSecret() {
  let bits = '';
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{5}/g)!.map((five) => BASE32[parseInt(five, 2)]).join('');
}
function decode(secret: string) {
  const bits = [...secret].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
}
/** RFC 6238: шестизначний код для Google Authenticator, 1Password тощо */
export function totp(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', decode(secret)).update(counter).digest();
  const at = hash[19] & 15;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Повертає крок, якому відповідає код, або null. Допускаємо 30 секунд розбіжності годинників. */
export function checkTotp(secret: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 1000 / STEP);
  return [current, current - 1, current + 1].find((step) => timingSafeEqual(Buffer.from(totp(secret, step)), Buffer.from(code))) ?? null;
}
export const otpauth = (secret: string, email: string) => `otpauth://totp/${encodeURIComponent(`Bright City:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Bright City')}`;
