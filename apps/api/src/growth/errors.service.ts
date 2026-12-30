import { type ArgumentsHost, Catch, HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { and, count, eq, gt, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import { ApiError, rootCause } from '../common/errors.js';
import { config } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { errorReports, users } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';

type Report = { source: 'api' | 'web' | 'browser'; message: string; stack?: string; path?: string };

@Injectable()
export class ErrorsService {
  private readonly log = new Logger('Errors');
  constructor(@Inject(DB) private readonly db: Db, private readonly mail: MailService) {}

  /** Однакові збої рахуємо разом, а лист надсилаємо лише про новий або той, що повернувся після виправлення. */
  async report({ source, message, stack = '', path = '' }: Report) {
    const clean = message.replace(/\s+/g, ' ').slice(0, 500);
    const shape = clean.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, 'ID').replace(/\d+/g, 'N');
    const where = stack.split('\n').find((line) => /\bat /.test(line))?.replace(/:\d+/g, '').replace(/[-.][\w-]{8,}\.js/g, '.js') ?? '';
    const fingerprint = createHash('sha256').update(`${source}|${shape}|${where}`).digest('hex').slice(0, 32);
    try {
      const values = { fingerprint, source, message: clean, stack: stack.slice(0, 4000), path: path.split('?')[0].slice(0, 300) };
      const [row] = await this.db.insert(errorReports).values(values).onConflictDoUpdate({
        target: errorReports.fingerprint,
        set: { count: sql`${errorReports.count} + 1`, lastSeenAt: new Date(), path: values.path, resolvedAt: null, notifiedAt: sql`case when ${errorReports.resolvedAt} is not null then null else ${errorReports.notifiedAt} end` },
      }).returning();
      if (row.notifiedAt) return;
      const [{ n }] = await this.db.select({ n: count() }).from(errorReports).where(gt(errorReports.notifiedAt, new Date(Date.now() - 3_600_000)));
      if (n >= 10) return;
      await this.db.update(errorReports).set({ notifiedAt: new Date() }).where(eq(errorReports.fingerprint, fingerprint));
      const to = config.alertEmail ? [config.alertEmail] : (await this.db.select({ email: users.email }).from(users).where(and(eq(users.role, 'admin'), sql`${users.blockedAt} is null`)).limit(5)).map((u) => u.email);
      for (const email of to) await this.mail.raw(email, 'uk', { subject: 'Збій на сайті: {{message}}', body: 'Де: {{source}} {{path}}\n\n{{message}}\n\nПовторні збої цього виду рахуємо в панелі й більше не турбуємо листами.', button: 'Відкрити панель' }, { message: clean.slice(0, 120), source, path: values.path }, `${config.siteUrl}/admin/health`);
    } catch (error) {
      this.log.error(`Збій не записано (${rootCause(error).message}): ${clean}`);
    }
  }
}

/** Несподівані помилки не показують подробиць назовні, але потрапляють у панель. */
@Catch() @Injectable()
export class ErrorFilter extends BaseExceptionFilter {
  private readonly log = new Logger('API');
  constructor(host: HttpAdapterHost, private readonly errors: ErrorsService) { super(host.httpAdapter); }
  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      // Відповіді самого фреймворку зводимо до наших кодів: сайт уміє їх перекладати
      const status = exception.getStatus();
      const code = ({ 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 413: 'bad_image', 429: 'too_many' } as Record<number, string>)[status] ?? 'validation';
      return super.catch(exception instanceof ApiError ? exception : new ApiError(status, code), host);
    }
    const known = exception as { type?: string; status?: number; message?: string };
    if (known.status === 400 || known.type === 'entity.too.large') return super.catch(new ApiError(400, 'validation'), host);
    const req = host.switchToHttp().getRequest<Request>();
    const cause = rootCause(exception);
    const { message } = cause;
    this.log.error(`${req.method} ${req.path}: ${message}`, cause.stack);
    if (!(exception instanceof ApiError)) void this.errors.report({ source: 'api', message, stack: cause.stack, path: `${req.method} ${req.path}` });
    return super.catch(exception instanceof ApiError ? exception : new ApiError(500, 'unknown'), host);
  }
}
