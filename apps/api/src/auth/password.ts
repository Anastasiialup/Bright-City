import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const OPTIONS: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const scrypt = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) =>
  scryptCallback(password.normalize('NFKC'), salt, 32, OPTIONS, (error, key) => (error ? reject(error) : resolve(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await scrypt(password, salt)).toString('base64')}`;
}

const DUMMY = await hashPassword(randomBytes(16).toString('hex'));

/** Для невідомого користувача рахуємо хеш так само довго, щоб не видати, чи є така пошта. */
export async function verifyPassword(password: string, stored: string | null | undefined) {
  const [salt, hash] = (stored || DUMMY).split('.').map((part) => Buffer.from(part, 'base64'));
  const equal = timingSafeEqual(await scrypt(password, salt), hash);
  return equal && Boolean(stored);
}
