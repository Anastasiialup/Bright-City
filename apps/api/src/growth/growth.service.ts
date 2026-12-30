import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { CatalogService } from '../catalog/catalog.service.js';
import { Audit } from '../common/common.module.js';
import { ApiError, notFound } from '../common/errors.js';
import { DB, type Db, type Tx } from '../db/db.module.js';
import { categories, cities, events, follows, newsletters, organizers, outbox, registrations, subscribers, users, type L10n, type Locale, type User } from '../db/schema.js';
import { link, MailService, pick, when } from '../mail/mail.service.js';

type Target = { kind: 'organizer' | 'city'; slug: string };
const unsubscribeUrl = (locale: Locale, kind: 'news' | 'digest' | 'reminders', token: string) => link(locale, `/unsubscribe?kind=${kind}&token=${token}`);

@Injectable()
export class GrowthService {
  constructor(@Inject(DB) private readonly db: Db, private readonly mail: MailService, private readonly catalog: CatalogService, private readonly audit: Audit) {}

  // ── Підписки на організаторів і міста ──────────────────────
  private async target({ kind, slug }: Target) {
    const row = kind === 'city' ? await this.db.query.cities.findFirst({ where: eq(cities.slug, slug) })
      : await this.db.query.organizers.findFirst({ where: and(eq(organizers.slug, slug), eq(organizers.hidden, false)) });
    if (!row) throw notFound();
    return kind === 'city' ? { cityId: row.id, organizerId: null } : { organizerId: row.id, cityId: null };
  }
  private same(user: User, to: { cityId: string | null; organizerId: string | null }) {
    return and(eq(follows.userId, user.id), to.cityId ? eq(follows.cityId, to.cityId) : eq(follows.organizerId, to.organizerId!));
  }
  async following(user: User, target: Target) { return { following: Boolean(await this.db.query.follows.findFirst({ where: this.same(user, await this.target(target)) })) }; }
  async follow(user: User, target: Target, on: boolean) {
    const to = await this.target(target);
    if (on) {
      await this.db.insert(follows).values({ userId: user.id, ...to }).onConflictDoNothing();
      // Натиснути «Стежити» й не отримувати листів було б дивно
      if (!user.digest) await this.db.update(users).set({ digest: true }).where(eq(users.id, user.id));
    } else await this.db.delete(follows).where(this.same(user, to));
    return { following: on };
  }
  follows(user: User) {
    return this.db.select({ organizer: { slug: organizers.slug, name: organizers.name }, city: { slug: cities.slug, name: cities.name } }).from(follows)
      .leftJoin(organizers, eq(organizers.id, follows.organizerId)).leftJoin(cities, eq(cities.id, follows.cityId)).where(eq(follows.userId, user.id)).orderBy(asc(follows.createdAt));
  }

  /** Раз на день один лист із новим від тих, за ким людина стежить. */
  async sendDigests() {
    const rows = await this.db.selectDistinctOn([users.id, events.startsAt, events.id], {
      userId: users.id, email: users.email, name: users.name, locale: users.locale, token: users.mailToken, eventId: events.id, slug: events.slug, title: events.title, startsAt: events.startsAt, seriesId: events.seriesId,
    }).from(follows).innerJoin(users, eq(users.id, follows.userId)).innerJoin(events, sql`${events.organizerId} = ${follows.organizerId} or ${events.cityId} = ${follows.cityId}`)
      .where(and(this.catalog.upcomingFilter(), eq(users.digest, true), isNull(users.blockedAt), isNotNull(users.emailVerifiedAt),
        sql`${events.publishedAt} > greatest(coalesce(${users.digestAt}, ${follows.createdAt}), ${follows.createdAt}, now() - interval '7 days')`,
        sql`not exists (select 1 from ${organizers} oo where oo.id = ${events.organizerId} and oo.user_id = ${users.id})`))
      .orderBy(users.id, events.startsAt, events.id).limit(20_000);
    const people = new Map<string, typeof rows>();
    for (const row of rows) people.set(row.userId, [...(people.get(row.userId) ?? []), row]);
    for (const list of people.values()) {
      const [{ userId, email, name, locale, token }] = list;
      const unique = list.filter((row, i) => !row.seriesId || list.findIndex((other) => other.seriesId === row.seriesId) === i);
      const text = unique.slice(0, 12).map((row) => `${pick(row.title, locale)}\n${when(row.startsAt, locale)}\n${link(locale, `/events/${row.slug}`)}`).join('\n\n');
      await this.db.transaction(async (tx) => {
        await tx.update(users).set({ digestAt: new Date() }).where(eq(users.id, userId));
        await this.mail.send('digest', { email, name, locale }, { path: '/events', vars: { list: text }, unsubscribe: unsubscribeUrl(locale, 'digest', token) }, tx);
      });
    }
  }

  /** Нагадування за добу та за дві години. Позначку ставимо в тій самій транзакції, тому двічі лист не піде. */
  async sendReminders() {
    for (const { key, field, hours, skip } of [
      { key: 'reminder_day' as const, field: 'remindedDayAt' as const, hours: 24, skip: 4 }, { key: 'reminder_hours' as const, field: 'remindedHoursAt' as const, hours: 2.25, skip: 0 },
    ]) {
      await this.db.transaction(async (tx) => {
        const rows = await tx.select({ id: registrations.id, code: registrations.code, event: events, user: users }).from(registrations)
          .innerJoin(events, eq(events.id, registrations.eventId)).innerJoin(users, eq(users.id, registrations.userId)).innerJoin(organizers, eq(organizers.id, events.organizerId))
          .where(and(
            eq(registrations.status, 'confirmed'), isNull(registrations[field]), eq(users.reminders, true), isNull(users.blockedAt), eq(events.status, 'published'), isNull(events.deletedAt), eq(organizers.hidden, false),
            gt(events.startsAt, new Date(Date.now() + skip * 3_600_000)), sql`${events.startsAt} <= now() + make_interval(mins => ${hours * 60})`,
            // Хто щойно записався, і так пам'ятає про подію
            sql`${registrations.joinedAt} < now() - interval '1 hour'`,
          )).limit(500).for('update', { of: registrations, skipLocked: true });
        for (const { id, code, event, user } of rows) {
          await tx.update(registrations).set({ [field]: new Date() }).where(eq(registrations.id, id));
          await this.mail.event(key, user, event, { path: `/account/tickets/${code}`, vars: { stream: this.mail.stream(event, user.locale) }, unsubscribe: unsubscribeUrl(user.locale, 'reminders', user.mailToken) }, tx);
        }
      });
    }
  }

  // ── Рекомендації ───────────────────────────────────────────
  /** Прості й зрозумілі бали: обрані теми, минулі записи, підписки, своє місто. */
  async recommended(user: User) {
    const [upcoming, tree, past, following] = await Promise.all([
      this.db.select({ id: events.id, categoryId: events.categoryId, organizerId: events.organizerId, cityId: events.cityId, format: events.format, seriesId: events.seriesId, startsAt: events.startsAt, taken: events.taken })
        .from(events).where(and(this.catalog.upcomingFilter(), gt(events.startsAt, new Date()),
          sql`not exists (select 1 from ${registrations} r where r.event_id = "events"."id" and r.user_id = ${user.id} and r.status <> 'cancelled')`,
          user.homeCityId ? sql`(${events.cityId} = ${user.homeCityId} or ${events.format} = 'online')` : undefined)).orderBy(asc(events.startsAt)).limit(400),
      this.db.select({ id: categories.id, parentId: categories.parentId, slug: categories.slug }).from(categories),
      this.db.select({ categoryId: events.categoryId, organizerId: events.organizerId }).from(registrations).innerJoin(events, eq(events.id, registrations.eventId)).where(and(eq(registrations.userId, user.id), eq(registrations.status, 'confirmed'))).limit(100),
      this.db.select({ organizerId: follows.organizerId, cityId: follows.cityId }).from(follows).where(eq(follows.userId, user.id)),
    ]);
    const root = new Map(tree.map((c) => [c.id, c.parentId ?? c.id]));
    const slug = new Map(tree.map((c) => [c.id, c.slug]));
    const liked = new Set(past.map((row) => root.get(row.categoryId)));
    const scored = upcoming.map((event) => {
      const top = root.get(event.categoryId)!;
      const score = (user.interests.includes(slug.get(top)!) || user.interests.includes(slug.get(event.categoryId)!) ? 4 : 0) + (liked.has(top) ? 2 : 0)
        + (following.some((f) => f.organizerId === event.organizerId) ? 3 : 0) + (event.cityId && following.some((f) => f.cityId === event.cityId) ? 1 : 0) + (past.some((row) => row.organizerId === event.organizerId) ? 1 : 0);
      return { event, score };
    }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.event.startsAt.getTime() - b.event.startsAt.getTime());
    const seen = new Set<string>();
    const ids = scored.filter(({ event }) => { const key = event.seriesId ?? event.id; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 6).map(({ event }) => event.id);
    return { items: await this.catalog.byIds(ids), tuned: user.interests.length > 0 };
  }

  // ── Розсилка ───────────────────────────────────────────────
  /** Підписка починає діяти лише після підтвердження: чужу адресу підписати не можна. */
  async subscribe(email: string, locale: Locale) {
    const [row] = await this.db.insert(subscribers).values({ email, locale }).onConflictDoUpdate({ target: subscribers.email, set: { locale } }).returning();
    if (row.confirmedAt) return;
    const recent = await this.db.$count(outbox, and(eq(outbox.toEmail, email), gt(outbox.createdAt, new Date(Date.now() - 10 * 60_000))));
    if (recent < 3) await this.mail.send('subscribe', { email, name: '', locale }, { path: `/unsubscribe?kind=confirm&token=${row.token}` });
  }
  async confirmSubscription(token: string) {
    const [row] = await this.db.update(subscribers).set({ confirmedAt: sql`coalesce(${subscribers.confirmedAt}, now())` }).where(eq(subscribers.token, token)).returning();
    if (!row) throw new ApiError(400, 'bad_token');
  }
  async unsubscribe(kind: string, token: string) {
    if (kind === 'news') await this.db.delete(subscribers).where(eq(subscribers.token, token));
    else await this.db.update(users).set(kind === 'digest' ? { digest: false } : { reminders: false }).where(eq(users.mailToken, token));
  }

  async newsletters() {
    const [items, [{ n }]] = await Promise.all([
      this.db.select().from(newsletters).orderBy(desc(newsletters.createdAt)).limit(50),
      this.db.select({ n: count() }).from(subscribers).where(isNotNull(subscribers.confirmedAt)),
    ]);
    return { items, subscribers: n };
  }
  async saveNewsletter(dto: { subject: L10n; body: L10n }, id?: string) {
    const [row] = id ? await this.db.update(newsletters).set(dto).where(and(eq(newsletters.id, id), isNull(newsletters.sentAt))).returning() : await this.db.insert(newsletters).values(dto).returning();
    if (!row) throw new ApiError(409, 'already_sent');
    return row;
  }
  async testNewsletter(admin: User, id: string) {
    const row = await this.db.query.newsletters.findFirst({ where: eq(newsletters.id, id) });
    if (!row) throw notFound();
    for (const locale of ['uk', ...(row.body.en ? ['en'] : [])] as Locale[]) await this.newsletterMail(row, admin.email, locale, link(locale, '/unsubscribe?kind=news&token=test'));
    return { ok: true };
  }
  async sendNewsletter(admin: User, id: string) {
    const people = await this.db.select().from(subscribers).where(isNotNull(subscribers.confirmedAt));
    // Подвійне натискання чи два адміністратори одночасно: розсилка піде один раз
    const sent = await this.db.transaction(async (tx) => {
      const [row] = await tx.update(newsletters).set({ sentAt: new Date(), recipients: people.length }).where(and(eq(newsletters.id, id), isNull(newsletters.sentAt))).returning();
      if (!row) throw new ApiError(409, 'already_sent');
      for (const person of people) await this.newsletterMail(row, person.email, person.locale, unsubscribeUrl(person.locale, 'news', person.token), tx);
      return row;
    });
    await this.audit.write(admin.id, 'newsletter.sent', 'newsletter', id, { subject: sent.subject.uk, recipients: people.length });
    return { sent: people.length };
  }
  private newsletterMail(row: { subject: L10n; body: L10n }, email: string, locale: Locale, unsubscribe: string, tx: Db | Tx = this.db) {
    return this.mail.raw(email, locale, { subject: '{{subject}}', body: '{{body}}', button: locale === 'uk' ? 'Переглянути події' : 'Browse events' }, { subject: pick(row.subject, locale), body: pick(row.body, locale) }, link(locale, '/events'), [], unsubscribe, tx);
  }

}
