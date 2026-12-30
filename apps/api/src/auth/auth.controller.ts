import { Body, Controller, Delete, Get, Inject, Ip, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import QRCode from 'qrcode';
import { HumanCheck } from '../common/common.module.js';
import { ApiError, notFound } from '../common/errors.js';
import { config, secureCookies } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { organizers, users, type Locale, type User } from '../db/schema.js';
import { link } from '../mail/mail.service.js';
import { DeleteAccountDto, EmailDto, LoginDto, PasswordDto, ProfileDto, RegisterDto, ResetDto, TokenDto, TotpDto, TotpOffDto } from './auth.dto.js';
import { RegistrationsService } from '../registrations/registrations.service.js';
import { Auth, CurrentUser } from './auth.guard.js';
import { AuthService, type Provider } from './auth.service.js';
import { newToken, SESSION_COOKIE, SessionService } from './session.service.js';

const STATE_COOKIE = 'bc_oauth';
const strict = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly human: HumanCheck,
    private readonly registrations: RegistrationsService,
  ) {}

  @Post('register') @Throttle(strict)
  async register(@Body() dto: RegisterDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    await this.human.verify(dto.website2, dto.captcha, ip);
    await this.sessions.start(res, await this.auth.register(dto));
    return { ok: true };
  }

  @Post('login') @Throttle(strict)
  async login(@Body() dto: LoginDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    await this.sessions.start(res, await this.auth.login(dto.email, dto.password, ip, dto.code));
    return { ok: true };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(res, req.cookies?.[SESSION_COOKIE]);
    return { ok: true };
  }

  @Get('me') @Auth()
  async me(@CurrentUser() user: User) {
    const organizer = await this.db.query.organizers.findFirst({ where: eq(organizers.userId, user.id) });
    return {
      id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale,
      verified: Boolean(user.emailVerifiedAt), hasPassword: Boolean(user.passwordHash), organizer: organizer ?? null,
      interests: user.interests, homeCityId: user.homeCityId, reminders: user.reminders, digest: user.digest, totp: Boolean(user.totpEnabledAt), canScan: await this.registrations.canScan(user),
    };
  }

  @Patch('me') @Auth()
  async update(@CurrentUser() user: User, @Body() dto: ProfileDto) {
    await this.db.update(users).set({ name: dto.name, locale: dto.locale, interests: dto.interests, homeCityId: dto.homeCityId, reminders: dto.reminders, digest: dto.digest }).where(eq(users.id, user.id));
    return { ok: true };
  }

  @Post('password') @Auth() @Throttle(strict)
  async password(@CurrentUser() user: User, @Body() dto: PasswordDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.changePassword(user, dto.current, dto.password);
    await this.sessions.start(res, user);
    return { ok: true };
  }

  @Post('2fa/setup') @Auth() @Throttle(strict)
  async totpSetup(@CurrentUser() user: User) {
    const { secret, url } = await this.auth.setupTotp(user);
    return { secret, qr: await QRCode.toString(url, { type: 'svg', margin: 2 }) };
  }
  @Post('2fa/enable') @Auth() @Throttle(strict)
  async totpEnable(@CurrentUser() user: User, @Body() dto: TotpDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.enableTotp(user, dto.code);
    await this.sessions.start(res, user);
    return { ok: true };
  }
  @Post('2fa/disable') @Auth() @Throttle(strict)
  async totpDisable(@CurrentUser() user: User, @Body() dto: TotpOffDto) { await this.auth.disableTotp(user, dto.password, dto.code); return { ok: true }; }

  @Delete('me') @Auth() @Throttle(strict)
  async remove(@CurrentUser() user: User, @Body() dto: DeleteAccountDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.deleteAccount(user, dto.password, dto.confirm);
    await this.sessions.end(res);
    return { ok: true };
  }

  @Post('verify') @Throttle(strict)
  async verify(@Body() dto: TokenDto) { await this.auth.verify(dto.token); return { ok: true }; }

  @Post('verify/resend') @Auth() @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resend(@CurrentUser() user: User) { await this.auth.sendVerification(user); return { ok: true }; }

  @Post('reset/request') @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async requestReset(@Body() dto: EmailDto, @Ip() ip: string) {
    await this.human.verify(dto.website2, dto.captcha, ip);
    await this.auth.requestReset(dto.email);
    return { ok: true };
  }

  @Post('reset') @Throttle(strict)
  async reset(@Body() dto: ResetDto) { await this.auth.reset(dto.token, dto.password); return { ok: true }; }

  @Get('providers')
  providers() { return this.auth.enabledProviders(); }

  @Get(':provider/start')
  start(@Param('provider') provider: Provider, @Query('locale') locale: string, @Query('next') next: string, @Res() res: Response) {
    if (!this.auth.enabledProviders().includes(provider)) throw notFound();
    const state = newToken();
    const value = JSON.stringify({ state, locale: locale === 'en' ? 'en' : 'uk', next: safeNext(next) });
    res.cookie(STATE_COOKIE, value, { httpOnly: true, sameSite: 'lax', secure: secureCookies, maxAge: 600_000, path: '/api/auth' });
    res.redirect(this.auth.authorizeUrl(provider, state));
  }

  @Get(':provider/callback')
  async callback(@Param('provider') provider: Provider, @Query('code') code: string, @Query('state') state: string, @Req() req: Request, @Res() res: Response) {
    if (!this.auth.enabledProviders().includes(provider)) throw notFound();
    let saved: { state: string; locale: Locale; next: string } | undefined;
    try { saved = JSON.parse(req.cookies?.[STATE_COOKIE]); } catch { /* cookie немає або зіпсована */ }
    res.clearCookie(STATE_COOKIE, { path: '/api/auth' });
    const locale = saved?.locale === 'en' ? 'en' : 'uk';
    try {
      if (!saved || !state || saved.state !== state || typeof code !== 'string') throw new ApiError(400, 'oauth_failed');
      await this.sessions.start(res, await this.auth.socialLogin(provider, code, locale));
      res.redirect(config.siteUrl + safeNext(saved.next));
    } catch (error) {
      const body = error instanceof ApiError ? (error.getResponse() as { code: string }) : { code: 'oauth_failed' };
      res.redirect(link(locale, `/login?error=${body.code}`));
    }
  }
}

/** Лише внутрішні адреси, щоб вхід не став відкритим редиректом. */
function safeNext(next: unknown) {
  return typeof next === 'string' && /^\/(?![/\\])[\w\-/?=&%.]*$/.test(next) ? next : '/account';
}
