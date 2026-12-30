import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/errors.js';

const WINDOW = 15 * 60_000;

/**
 * Стримує підбір пароля: 8 невдалих спроб з однієї адреси або 40 до одного акаунта за 15 хвилин.
 * Другий поріг вищий, щоб зловмисник не міг легко заблокувати вхід власникові.
 */
@Injectable()
export class LoginGuard {
  private readonly hits = new Map<string, { count: number; until: number }>();

  check(email: string, ip: string) {
    if (this.count(`${email}|${ip}`) >= 8 || this.count(email) >= 40) throw new ApiError(429, 'too_many');
  }
  fail(email: string, ip: string) {
    if (this.hits.size > 20_000) for (const [key, hit] of this.hits) if (hit.until < Date.now()) this.hits.delete(key);
    for (const key of [`${email}|${ip}`, email]) this.hits.set(key, { count: this.count(key) + 1, until: Date.now() + WINDOW });
  }
  reset(email: string, ip: string) { this.hits.delete(`${email}|${ip}`); }
  private count(key: string) { const hit = this.hits.get(key); return hit && hit.until > Date.now() ? hit.count : 0; }
}
