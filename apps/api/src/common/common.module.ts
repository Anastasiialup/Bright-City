import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { config } from '../config.js';
import { DB, type Db } from '../db/db.module.js';
import { auditLog } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';
import { ApiError } from './errors.js';

export type Tag = 'events' | 'categories' | 'articles' | 'pages' | 'settings';

@Injectable()
export class SiteCache {
  private readonly log = new Logger('SiteCache');
  /** Просить Next.js перебудувати сторінки, на які вплинула зміна. */
  refresh(...tags: Tag[]) {
    void fetch(`${config.webInternalUrl}/revalidate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-revalidate-secret': config.revalidateSecret },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
    }).then((res) => { if (!res.ok) this.log.warn(`Кеш не скинуто: ${res.status}`); })
      .catch(() => this.log.warn('Сайт не відповідає, кеш оновиться сам за кілька хвилин.'));
  }
}

@Injectable()
export class Audit {
  constructor(@Inject(DB) private readonly db: Db) {}
  async write(actorId: string, action: string, entity: string, entityId = '', details: Record<string, unknown> = {}) {
    await this.db.insert(auditLog).values({ actorId, action, entity, entityId, details });
  }
}

/** Приманка для ботів (поле, якого люди не бачать) і Turnstile, якщо задано ключ. */
@Injectable()
export class HumanCheck {
  async verify(honeypot: string | undefined, token: string | undefined, ip: string | undefined) {
    if (honeypot) throw new ApiError(400, 'captcha');
    if (!config.turnstileSecret) return;
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstileSecret, response: token || '', remoteip: ip || '' }),
      signal: AbortSignal.timeout(8000),
    }).then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }));
    if (!res.success) throw new ApiError(400, 'captcha');
  }
}

@Global()
@Module({ providers: [SiteCache, Audit, HumanCheck, MailService], exports: [SiteCache, Audit, HumanCheck, MailService] })
export class CommonModule {}
