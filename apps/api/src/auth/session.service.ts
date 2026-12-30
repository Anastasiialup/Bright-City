import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { secureCookies } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { sessions, users, type User } from '../db/schema.js';

export const SESSION_COOKIE = 'bc_session';
/** Не секрет: лише підказує шапці сайту, яке посилання показати. Права перевіряє API. */
const HINT_COOKIE = 'bc_role';
const LIFETIME = 30 * 24 * 60 * 60 * 1000;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

@Injectable()
export class SessionService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async find(token: string): Promise<User | undefined> {
    const [row] = await this.db.select({ user: users }).from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), isNull(users.blockedAt)));
    return row?.user;
  }

  async start(res: Response, user: Pick<User, 'id' | 'role'>) {
    const token = newToken();
    await this.db.delete(sessions).where(and(eq(sessions.userId, user.id), lt(sessions.expiresAt, new Date())));
    await this.db.insert(sessions).values({ tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + LIFETIME) });
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: secureCookies, maxAge: LIFETIME, path: '/' });
    this.hint(res, user.role);
  }

  hint(res: Response, role: User['role']) {
    res.cookie(HINT_COOKIE, role, { sameSite: 'lax', secure: secureCookies, maxAge: LIFETIME, path: '/' });
  }

  async end(res: Response, token?: string) {
    if (token) await this.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.clearCookie(HINT_COOKIE, { path: '/' });
  }

  async endAll(userId: string) {
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }
}
