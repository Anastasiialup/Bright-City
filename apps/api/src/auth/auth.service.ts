import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gt, isNull, lt, ne } from 'drizzle-orm';
import { ApiError } from '../common/errors.js';
import { config } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { events, organizers, subscribers, tokens, users, type Locale, type User } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';
import { MetricsService } from '../growth/metrics.service.js';
import { RegistrationsService } from '../registrations/registrations.service.js';
import { LoginGuard } from './login-guard.js';
import { checkTotp, newTotpSecret, otpauth } from './totp.js';
import type { RegisterDto } from './auth.dto.js';
import { hashPassword, verifyPassword } from './password.js';
import { hashToken, newToken, SessionService } from './session.service.js';

export type Provider = 'google' | 'facebook';
type SocialProfile = { id: string; email?: string; name: string };

const PROVIDERS = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
  },
  facebook: {
    authorize: 'https://www.facebook.com/dialog/oauth',
    token: 'https://graph.facebook.com/oauth/access_token',
    profile: 'https://graph.facebook.com/me?fields=id,name,email',
    scope: 'email,public_profile',
  },
} as const;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
    private readonly metrics: MetricsService,
    private readonly registrations: RegistrationsService,
    private readonly guard: LoginGuard,
  ) {}

  async register(dto: RegisterDto): Promise<User> {
    const [user] = await this.db.insert(users)
      .values({ email: dto.email, name: dto.name, locale: dto.locale, passwordHash: await hashPassword(dto.password) })
      .onConflictDoNothing({ target: users.email }).returning();
    if (!user) throw new ApiError(409, 'email_taken', { email: 'taken' });
    await this.sendVerification(user);
    void this.metrics.add('signup').catch(() => undefined);
    return user;
  }

  async login(email: string, password: string, ip: string, code?: string): Promise<User> {
    this.guard.check(email, ip);
    const user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (!(await verifyPassword(password, user?.passwordHash)) || !user) {
      this.guard.fail(email, ip);
      throw new ApiError(401, 'bad_credentials');
    }
    if (user.blockedAt) throw new ApiError(403, 'blocked');
    if (user.totpEnabledAt) {
      if (!code) throw new ApiError(401, 'code_required');
      if (!(await this.useTotp(user, code))) {
        this.guard.fail(email, ip);
        throw new ApiError(401, 'bad_code');
      }
    }
    this.guard.reset(email, ip);
    return user;
  }

  /** Приймає код лише один раз: перехоплений код не спрацює вдруге навіть у ті самі 30 секунд. */
  private async useTotp(user: User, code: string) {
    const step = user.totpSecret ? checkTotp(user.totpSecret, code) : null;
    if (step === null) return false;
    const done = await this.db.update(users).set({ totpStep: step }).where(and(eq(users.id, user.id), lt(users.totpStep, step))).returning({ id: users.id });
    return done.length > 0;
  }

  async setupTotp(user: User) {
    if (user.totpEnabledAt) throw new ApiError(409, 'totp_enabled');
    const secret = newTotpSecret();
    await this.db.update(users).set({ totpSecret: secret }).where(and(eq(users.id, user.id), isNull(users.totpEnabledAt)));
    return { secret, url: otpauth(secret, user.email) };
  }
  async enableTotp(user: User, code: string) {
    if (user.totpEnabledAt || !user.totpSecret) throw new ApiError(409, 'totp_enabled');
    if (!(await this.useTotp(user, code))) throw new ApiError(400, 'validation', { code: 'wrong' });
    await this.db.update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, user.id));
    await this.sessions.endAll(user.id);
  }
  async disableTotp(user: User, password: string, code: string) {
    if (!(await verifyPassword(password, user.passwordHash))) throw new ApiError(400, 'validation', { password: 'wrong' });
    if (!(await this.useTotp(user, code))) throw new ApiError(400, 'validation', { code: 'wrong' });
    await this.db.update(users).set({ totpSecret: null, totpEnabledAt: null }).where(eq(users.id, user.id));
  }

  /** Видаляє акаунт і все, що з ним пов'язано. Місця на майбутніх подіях одразу отримують інші. */
  async deleteAccount(user: User, password: string | undefined, confirm: string) {
    if (user.passwordHash ? !(await verifyPassword(password || '', user.passwordHash)) : false) throw new ApiError(400, 'validation', { password: 'wrong' });
    if (confirm.trim().toLowerCase() !== user.email) throw new ApiError(400, 'validation', { confirm: 'wrong' });
    if (user.role === 'admin') {
      const [{ n }] = await this.db.select({ n: count() }).from(users).where(and(eq(users.role, 'admin'), ne(users.id, user.id), isNull(users.blockedAt)));
      if (!n) throw new ApiError(409, 'last_admin');
    }
    const [{ n }] = await this.db.select({ n: count() }).from(events).innerJoin(organizers, eq(organizers.id, events.organizerId))
      .where(and(eq(organizers.userId, user.id), eq(events.status, 'published'), gt(events.endsAt, new Date()), isNull(events.deletedAt)));
    if (n) throw new ApiError(409, 'has_events');
    await this.db.transaction(async (tx) => {
      await this.registrations.releaseAll(tx, user.id);
      await tx.delete(subscribers).where(eq(subscribers.email, user.email));
      await tx.delete(users).where(eq(users.id, user.id));
    });
  }

  async sendVerification(user: User) {
    if (user.emailVerifiedAt) return;
    const token = await this.issue(user.id, 'verify', 24);
    await this.mail.send('verify', user, { path: `/verify?token=${token}` });
  }

  async verify(token: string) {
    const userId = await this.consume(token, 'verify');
    await this.db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  }

  /** Відповідь однакова незалежно від того, чи є такий акаунт. */
  async requestReset(email: string) {
    const user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (!user || user.blockedAt) return;
    const token = await this.issue(user.id, 'reset', 1);
    await this.mail.send('reset', user, { path: `/reset?token=${token}` });
  }

  async reset(token: string, password: string) {
    const userId = await this.consume(token, 'reset');
    await this.db.update(users).set({ passwordHash: await hashPassword(password), emailVerifiedAt: new Date() }).where(eq(users.id, userId));
    await this.sessions.endAll(userId);
  }

  async changePassword(user: User, current: string | undefined, password: string) {
    if (user.passwordHash && !(await verifyPassword(current || '', user.passwordHash))) {
      throw new ApiError(400, 'validation', { current: 'wrong' });
    }
    await this.db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
    await this.sessions.endAll(user.id);
  }

  enabledProviders() {
    return (Object.keys(PROVIDERS) as Provider[]).filter((name) => config.oauth[name].id && config.oauth[name].secret);
  }

  authorizeUrl(provider: Provider, state: string) {
    const url = new URL(PROVIDERS[provider].authorize);
    url.search = new URLSearchParams({
      client_id: config.oauth[provider].id, redirect_uri: this.redirectUri(provider),
      response_type: 'code', scope: PROVIDERS[provider].scope, state,
      // На спільному комп'ютері Google має спитати, чий це акаунт
      ...(provider === 'google' && { prompt: 'select_account' }),
    }).toString();
    return url.toString();
  }

  async socialLogin(provider: Provider, code: string, locale: Locale): Promise<User> {
    const profile = await this.fetchProfile(provider, code);
    const column = provider === 'google' ? users.googleId : users.facebookId;
    const idField = provider === 'google' ? { googleId: profile.id } : { facebookId: profile.id };

    let user = await this.db.query.users.findFirst({ where: eq(column, profile.id) });
    if (!user) {
      if (!profile.email) throw new ApiError(400, 'oauth_no_email');
      const email = profile.email.toLowerCase();
      const existing = await this.db.query.users.findFirst({ where: eq(users.email, email) });
      if (existing) {
        // Непідтверджений акаунт міг створити хтось інший на чужу пошту:
        // справжній власник забирає його, а старий пароль і сесії зникають.
        const claim = existing.emailVerifiedAt ? {} : { passwordHash: null, emailVerifiedAt: new Date() };
        if (!existing.emailVerifiedAt) await this.sessions.endAll(existing.id);
        [user] = await this.db.update(users).set({ ...idField, ...claim }).where(eq(users.id, existing.id)).returning();
      } else {
        [user] = await this.db.insert(users)
          .values({ ...idField, email, name: profile.name.slice(0, 80) || email.split('@')[0], locale, emailVerifiedAt: new Date() }).returning();
      }
    }
    if (user.blockedAt) throw new ApiError(403, 'blocked');
    // Інакше соцмережа стала б обхідним шляхом повз другий крок
    if (user.totpEnabledAt) throw new ApiError(403, 'use_password');
    return user;
  }

  private redirectUri(provider: Provider) { return `${config.siteUrl}/api/auth/${provider}/callback`; }

  private async fetchProfile(provider: Provider, code: string): Promise<SocialProfile> {
    const { id, secret } = config.oauth[provider];
    const request = async (url: string, init: RequestInit) => {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (!res?.ok) throw new ApiError(502, 'oauth_failed');
      return res.json() as Promise<Record<string, unknown>>;
    };
    const token = await request(PROVIDERS[provider].token, {
      method: 'POST',
      body: new URLSearchParams({ client_id: id, client_secret: secret, code, redirect_uri: this.redirectUri(provider), grant_type: 'authorization_code' }),
    });
    const data = await request(PROVIDERS[provider].profile, { headers: { authorization: `Bearer ${token.access_token}` } });
    const verified = provider === 'facebook' || data.email_verified === true;
    return { id: String(data.sub ?? data.id), email: verified && data.email ? String(data.email) : undefined, name: String(data.name ?? '') };
  }

  private async issue(userId: string, kind: 'verify' | 'reset', hours: number) {
    const token = newToken();
    await this.db.delete(tokens).where(and(eq(tokens.userId, userId), eq(tokens.kind, kind)));
    await this.db.insert(tokens).values({ tokenHash: hashToken(token), userId, kind, expiresAt: new Date(Date.now() + hours * 3_600_000) });
    return token;
  }

  private async consume(token: string, kind: 'verify' | 'reset') {
    const [row] = await this.db.delete(tokens)
      .where(and(eq(tokens.tokenHash, hashToken(token)), eq(tokens.kind, kind), gt(tokens.expiresAt, new Date()))).returning();
    if (!row) throw new ApiError(400, 'bad_token');
    return row.userId;
  }
}
