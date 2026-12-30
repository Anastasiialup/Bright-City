import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { and, lt, ne, sql } from 'drizzle-orm';
import { rootCause } from '../common/errors.js';
import { toKyiv } from '../common/kyiv.js';
import { config } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { errorReports, jobState, outbox, sessions, staffInvites, subscribers, tokens } from '../db/schema.js';
import { ErrorsService } from '../growth/errors.service.js';
import { GrowthService } from '../growth/growth.service.js';
import { MailService } from '../mail/mail.service.js';
import { RegistrationsService } from '../registrations/registrations.service.js';

const DIGEST_HOUR = 10;

/** Регулярні справи: нагадування, прострочені оплати, щоденний лист, черга пошти, прибирання. */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Jobs');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Db, private readonly registrations: RegistrationsService, private readonly growth: GrowthService,
    private readonly mail: MailService, private readonly errors: ErrorsService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), config.jobsIntervalMinutes * 60_000);
    setTimeout(() => void this.tick(), 3_000).unref();
  }
  onApplicationShutdown() { clearInterval(this.timer); }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.run('expireHolds', () => this.registrations.expireHolds());
      await this.run('reminders', () => this.growth.sendReminders());
      const { day, time } = toKyiv(new Date());
      if (Number(time.slice(0, 2)) >= DIGEST_HOUR && (await this.once('digest', day))) await this.run('digest', () => this.growth.sendDigests());
      if (await this.once('cleanup', day)) await this.run('cleanup', () => this.cleanup());
      await this.run('mail', () => this.mail.drain());
    } catch (error) {
      this.log.warn(`Завдання відкладено: ${rootCause(error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Збій одного завдання не зупиняє решту */
  private async run(name: string, job: () => Promise<unknown>) {
    try { await job(); } catch (error) {
      const { message, stack } = rootCause(error);
      this.log.error(`${name}: ${message}`, stack);
      await this.errors.report({ source: 'api', message: `Завдання ${name}: ${message}`, stack, path: `jobs/${name}` });
    }
  }
  /** Раз на день, навіть якщо працює кілька серверів */
  private async once(key: string, value: string) {
    const rows = await this.db.insert(jobState).values({ key, value }).onConflictDoUpdate({ target: jobState.key, set: { value }, setWhere: ne(jobState.value, value) }).returning();
    return rows.length > 0;
  }
  private async cleanup() {
    const month = new Date(Date.now() - 30 * 86_400_000);
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await this.db.delete(tokens).where(lt(tokens.expiresAt, new Date()));
    await this.db.delete(staffInvites).where(lt(staffInvites.expiresAt, new Date()));
    await this.db.delete(outbox).where(and(sql`${outbox.status} in ('sent', 'failed')`, lt(outbox.createdAt, month)));
    await this.db.delete(errorReports).where(lt(errorReports.lastSeenAt, new Date(Date.now() - 90 * 86_400_000)));
    await this.db.delete(subscribers).where(and(sql`${subscribers.confirmedAt} is null`, lt(subscribers.createdAt, month)));
  }
}
