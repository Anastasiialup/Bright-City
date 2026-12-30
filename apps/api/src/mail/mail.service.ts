import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, gt, sql } from 'drizzle-orm';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { config } from '../config.js';
import { DB, type Db, type Tx } from '../db/db.module.js';
import { cities, mailTemplates, outbox, type EventRow, type L10n, type Locale, type MailCopy, type User } from '../db/schema.js';
import { fill, TEMPLATES, type TemplateKey } from './templates.js';

export type Recipient = Pick<User, 'email' | 'name' | 'locale'>;
export type MailEvent = Pick<EventRow, 'slug' | 'title' | 'startsAt' | 'format' | 'cityId' | 'venue' | 'address' | 'onlineUrl'>;
type Extra = { path: string; vars?: Record<string, string>; qr?: string[]; unsubscribe?: string };

/** Масові листи впізнаємо за посиланням для відписки. */
const BULK = sql`(unsubscribe_url ~ 'kind=(news|digest)')`;
export const createTransport = () => (config.smtp.transport ? nodemailer.createTransport(config.smtp.transport as string) : null);

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const pick = (text: L10n, locale: Locale) => text[locale] || text.uk;
export const link = (locale: Locale, path: string) => `${config.siteUrl}${locale === 'en' ? '/en' : ''}${path}`;
export const when = (date: Date, locale: Locale) => new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Kiev' }).format(date);

function layout(locale: Locale, body: string, button: string, url: string, qr: string[], unsubscribe: string) {
  // Посилання робимо клікабельними вже після екранування, тому чужий HTML сюди не потрапить
  const linked = (text: string) => escape(text).replace(/https?:\/\/[^\s<]+/g, (found) => `<a href="${found}" style="color:#1f4f9c">${found}</a>`).replace(/\n/g, '<br>');
  return `<!doctype html><html lang="${locale}"><body style="margin:0;padding:24px 12px;background:#e8eef6;font:16px/1.5 Arial,sans-serif;color:#182a45">
<div style="max-width:520px;margin:auto"><div style="padding:14px 28px;background:#182a45;color:#fff;font-weight:bold"><span style="display:inline-block;width:12px;height:12px;margin-right:8px;background:#ffc93c"></span>Bright City</div>
<div style="padding:28px;background:#fff">${body.split(/\n{2,}/).map((part) => `<p style="margin:0 0 14px">${linked(part)}</p>`).join('')}
${qr.map((code, i) => `<p style="margin:0 0 14px"><img src="cid:qr${i}" width="200" height="200" alt="QR ${escape(code)}"><br><b>${escape(code)}</b></p>`).join('')}
${button ? `<p style="margin:22px 0 0"><a href="${escape(url)}" style="display:inline-block;padding:12px 20px;background:#ffc93c;color:#182a45;font-weight:bold;text-decoration:none">${escape(button)}</a></p>` : ''}</div>
${unsubscribe ? `<p style="padding:0 28px;font-size:13px;color:#4a5c78"><a href="${escape(unsubscribe)}" style="color:#4a5c78">${locale === 'uk' ? 'Не надсилати таких листів' : 'Stop these emails'}</a></p>` : ''}</div></body></html>`;
}

@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');
  private readonly transport = createTransport();
  private draining = false;

  constructor(@Inject(DB) private readonly db: Db) {}

  /** Кладе лист у чергу. Усередині транзакції передайте tx: лист піде, лише якщо вона завершиться. */
  async send(key: TemplateKey, to: Recipient, extra: Extra, tx: Db | Tx = this.db) {
    const saved = await tx.query.mailTemplates.findFirst({ where: eq(mailTemplates.key, key) });
    const copy = (saved?.content ?? TEMPLATES[key])[to.locale];
    await this.raw(to.email, to.locale, copy, { name: to.name, ...extra.vars }, link(to.locale, extra.path), extra.qr, extra.unsubscribe, tx);
  }

  async raw(email: string, locale: Locale, copy: MailCopy, vars: Record<string, string>, url: string, qr: string[] = [], unsubscribe = '', tx: Db | Tx = this.db) {
    const [subject, body, button] = [fill(copy.subject, vars).replace(/[\r\n]+/g, ' ').slice(0, 200), fill(copy.body, vars), fill(copy.button, vars)];
    await tx.insert(outbox).values({
      toEmail: email, subject, text: [body, button && `${button}: ${url}`, unsubscribe].filter(Boolean).join('\n\n'),
      html: layout(locale, body, button, url, qr, unsubscribe), qr, unsubscribeUrl: unsubscribe,
    });
    // Невелика пауза дає транзакції завершитися. Якщо не встигла, лист забере наступний запуск черги.
    setTimeout(() => void this.drain(), 400).unref();
  }

  async event(key: TemplateKey, to: Recipient, event: MailEvent, extra: Partial<Extra> = {}, tx: Db | Tx = this.db) {
    const l = to.locale;
    const online = event.format === 'online';
    const city = event.cityId ? await tx.query.cities.findFirst({ where: eq(cities.id, event.cityId) }) : undefined;
    const where = online ? (l === 'uk' ? 'Онлайн' : 'Online') : [pick(event.venue, l), pick(event.address, l), city && pick(city.name, l)].filter(Boolean).join(', ');
    await this.send(key, to, { path: `/events/${event.slug}`, ...extra, vars: { event: pick(event.title, l), when: when(event.startsAt, l), where, ...extra.vars } }, tx);
  }
  /** Рядок із посиланням на трансляцію для тих, хто має квиток */
  stream(event: MailEvent, locale: Locale) {
    return event.format === 'online' && event.onlineUrl ? `${locale === 'uk' ? 'Посилання на трансляцію' : 'Stream link'}: ${event.onlineUrl}` : '';
  }

  /** Скільки ще можна надіслати за безкоштовним лімітом. Третину бережемо для квитків: розсилка й дайджести зачекають до завтра. */
  private async room() {
    const limit = config.smtp.transport ? config.smtp.dailyLimit : 0;
    if (!limit) return { all: 20, bulk: true };
    const sent = await this.db.$count(outbox, gt(outbox.sentAt, new Date(Date.now() - 86_400_000)));
    const bulk = Math.floor(limit * 2 / 3) - sent;
    return { all: Math.min(20, limit - sent, bulk > 0 ? bulk : 20), bulk: bulk > 0 };
  }

  /** Надіслані листи зберігаємо без тексту: у ньому бувають одноразові посилання. SKIP LOCKED дозволяє кільком серверам працювати разом без подвійних листів. */
  async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      for (;;) {
        const room = await this.room();
        if (room.all <= 0) return;
        const { rows } = await this.db.execute<{ id: number }>(sql`
          update ${outbox} set status = 'sending', attempts = attempts + 1, send_after = now() + interval '10 minutes'
          where id in (select id from ${outbox} where status in ('queued', 'sending') and send_after <= now() and (${room.bulk} or not ${BULK}) order by ${BULK}, id limit ${room.all} for update skip locked) returning id`);
        if (!rows.length) return;
        for (const { id } of rows) await this.deliver(id);
      }
    } catch (error) {
      this.log.error(`Черга листів зупинилася: ${(error as Error).message}`);
    } finally {
      this.draining = false;
    }
  }

  private async deliver(id: number) {
    const mail = await this.db.query.outbox.findFirst({ where: eq(outbox.id, id) });
    if (!mail) return;
    try {
      if (this.transport) {
        await this.transport.sendMail({
          from: config.smtp.from, to: mail.toEmail, subject: mail.subject, text: mail.text, html: mail.html,
          attachments: await Promise.all(mail.qr.map(async (code, i) => ({ filename: `ticket-${code}.png`, cid: `qr${i}`, content: await QRCode.toBuffer(`${config.siteUrl}/checkin/${code}`, { width: 360, margin: 2 }) }))),
          headers: mail.unsubscribeUrl ? { 'List-Unsubscribe': `<${mail.unsubscribeUrl.replace(/\/(en\/)?unsubscribe\?/, '/api/content/unsubscribe?')}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
        });
      } else {
        this.log.log(`[без SMTP] ${mail.toEmail} | ${mail.subject}\n${mail.text}`);
      }
      await this.db.update(outbox).set({ status: 'sent', sentAt: new Date(), error: '', text: '', html: '', qr: [] }).where(eq(outbox.id, id));
    } catch (error) {
      const message = (error as Error).message.slice(0, 500);
      const failed = mail.attempts >= 5;
      this.log.error(`Лист «${mail.subject}» не надіслано (спроба ${mail.attempts}): ${message}`);
      await this.db.update(outbox).set({ status: failed ? 'failed' : 'queued', error: message, sendAfter: new Date(Date.now() + 5 ** mail.attempts * 60_000) }).where(eq(outbox.id, id));
    }
  }
}
