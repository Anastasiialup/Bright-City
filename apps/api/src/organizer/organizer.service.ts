import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { hashToken, newToken } from '../auth/session.service.js';
import { Audit, SiteCache } from '../common/common.module.js';
import { newCode } from '../common/codes.js';
import { ApiError, forbidden, notFound } from '../common/errors.js';
import { fromKyiv, shift, toKyiv } from '../common/kyiv.js';
import { organizerCard, platformCard, PLANS, type Plan } from '../common/payments.js';
import { changeSlug, uniqueSlug } from '../common/unique-slug.js';
import { DB, type Db, type Tx } from '../db/db.module.js';
import { categories, cities, events, organizers, organizerStaff, promotions, registrations, staffInvites, tickets, ticketTypes, users, type EventRow, type Organizer, type User } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';
import { RegistrationsService } from '../registrations/registrations.service.js';
import type { EventDto, OrganizerDto, TicketTypeDto } from './organizer.dto.js';

@Injectable()
export class OrganizerService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly registrations: RegistrationsService,
    private readonly mail: MailService,
    private readonly audit: Audit,
    private readonly cache: SiteCache,
  ) {}

  /** Створює або оновлює профіль організатора. Звичайний користувач при цьому отримує роль. */
  async saveProfile(user: User, dto: OrganizerDto): Promise<User['role']> {
    if (!user.emailVerifiedAt) throw new ApiError(403, 'email_not_verified');
    if (dto.payoutCard && !dto.payoutHolder) throw new ApiError(400, 'validation', { payoutHolder: 'required' });
    const existing = await this.db.query.organizers.findFirst({ where: eq(organizers.userId, user.id) });
    if (existing) {
      await this.db.update(organizers).set({ ...dto }).where(eq(organizers.id, existing.id));
      // Зміна картки — найцікавіше для шахрая, тому вона завжди лишає слід
      if (existing.payoutCard !== dto.payoutCard) await this.audit.write(user.id, 'organizer.card_changed', 'organizer', existing.id, { last4: dto.payoutCard.slice(-4) });
      this.cache.refresh('events');
      return user.role;
    }
    const role = user.role === 'user' ? 'organizer' : user.role;
    await this.db.transaction(async (tx) => {
      await tx.insert(organizers).values({ ...dto, userId: user.id, slug: await uniqueSlug(tx, 'organizers', dto.name) });
      await tx.update(users).set({ role }).where(eq(users.id, user.id));
    });
    await this.audit.write(user.id, 'organizer.created', 'organizer', dto.name);
    return role;
  }

  async list(user: User) {
    const profile = await this.profile(user);
    const orders = (status: string) => sql<number>`(select count(*)::int from ${registrations} r where r.event_id = "events"."id" and r.status = ${status})`;
    const came = sql<number>`(select count(*)::int from ${tickets} t join ${registrations} r on r.id = t.registration_id where r.event_id = "events"."id" and t.checked_in_at is not null)`;
    const income = sql<number>`(select coalesce(sum(r.amount), 0)::int from ${registrations} r where r.event_id = "events"."id" and r.status = 'confirmed')`;
    return this.db.select({
      id: events.id, code: events.code, slug: events.slug, status: events.status, title: events.title, startsAt: events.startsAt, endsAt: events.endsAt,
      capacity: events.capacity, taken: events.taken, views: events.views, rejectReason: events.rejectReason, deletedAt: events.deletedAt, seriesId: events.seriesId,
      featuredUntil: events.featuredUntil, toppedUntil: events.toppedUntil, waitlist: orders('waitlist'), review: orders('review'), checkedIn: came, income,
    }).from(events).where(eq(events.organizerId, profile.id)).orderBy(desc(events.startsAt)).limit(500);
  }

  async create(user: User, dto: EventDto) {
    const profile = await this.profile(user);
    await this.check(dto, profile);
    const values = this.values(user, dto);
    const dates = Array.from({ length: dto.repeat?.count ?? 1 }, (_, n) => (dto.repeat ? shift(values.startsAt, dto.repeat.every, n) : values.startsAt));
    const seriesId = dates.length > 1 ? randomUUID() : null;
    const length = values.endsAt.getTime() - values.startsAt.getTime();
    const first = await this.db.transaction(async (tx) => {
      let first: EventRow | undefined;
      for (const startsAt of dates) {
        const wanted = dto.slug || dto.title.uk;
        const slug = await uniqueSlug(tx, 'events', first ? `${first.slug} ${toKyiv(startsAt).day}` : wanted);
        if (dto.slug && !first && slug !== dto.slug) throw new ApiError(400, 'validation', { slug: 'taken' });
        const [event] = await tx.insert(events).values({ ...values, organizerId: profile.id, slug, seriesId, startsAt, endsAt: new Date(startsAt.getTime() + length), status: dto.submit ? 'pending' : 'draft' }).returning();
        await this.saveTypes(tx, event.id, dto.ticketTypes.map(({ id: _id, ...type }) => type));
        first ??= event;
      }
      return first!;
    });
    await this.audit.write(user.id, dto.submit ? 'event.submitted' : 'event.created', 'event', first.id, { title: first.title.uk, dates: dates.length });
    return first;
  }

  async get(user: User, id: string) {
    const event = await this.owned(user, id);
    const [types, ahead] = await Promise.all([this.registrations.types(this.db, id), this.siblings(this.db, event)]);
    return { ...event, ticketTypes: types, seriesAhead: ahead.length };
  }

  async update(user: User, id: string, dto: EventDto) {
    const before = await this.owned(user, id);
    if (before.status === 'cancelled' || before.deletedAt) throw new ApiError(409, 'event_closed');
    const profile = await this.db.query.organizers.findFirst({ where: eq(organizers.id, before.organizerId) });
    await this.check(dto, profile!, before);
    const values = this.values(user, dto);

    const result = await this.db.transaction(async (tx) => {
      const event = await this.apply(tx, user, before, dto, values, dto.ticketTypes);
      if (dto.slug && dto.slug !== before.slug) await changeSlug(tx, 'event', id, before.slug, dto.slug, Boolean(before.publishedAt));
      if (dto.series) {
        const time = toKyiv(values.startsAt).time;
        const length = values.endsAt.getTime() - values.startsAt.getTime();
        for (const sibling of await this.siblings(tx, before)) {
          // У кожної дати лишається свій день, а час і тривалість беремо з відредагованої
          const startsAt = fromKyiv(toKyiv(sibling.startsAt).day, time);
          const own = await this.registrations.types(tx, sibling.id);
          await this.apply(tx, user, sibling, dto, { ...values, startsAt, endsAt: new Date(startsAt.getTime() + length) }, dto.ticketTypes.map((type, i) => ({ ...type, id: own[i]?.id })));
        }
      }
      return event;
    });
    await this.audit.write(user.id, 'event.updated', 'event', id, { title: result.title.uk, series: Boolean(dto.series) });
    this.cache.refresh('events');
    return result;
  }

  private async apply(tx: Tx, user: User, before: EventRow, dto: EventDto, values: ReturnType<OrganizerService['values']>, types: TicketTypeDto[]) {
    const locked = await this.registrations.lock(tx, before.id);
    if (dto.capacity !== null && dto.capacity < locked.taken) throw new ApiError(400, 'validation', { capacity: 'belowTaken' });
    await this.saveTypes(tx, before.id, types);
    const moved = locked.startsAt.getTime() !== values.startsAt.getTime() || locked.format !== values.format || locked.cityId !== values.cityId
      || locked.address.uk !== values.address.uk || locked.venue.uk !== values.venue.uk;
    const [event] = await tx.update(events).set({
      ...values, status: dto.submit && ['draft', 'rejected'].includes(locked.status) ? 'pending' : locked.status,
      editedAfterReview: locked.status === 'published' && user.role !== 'admin' ? true : locked.editedAfterReview,
    }).where(eq(events.id, before.id)).returning();
    if (event.status === 'published') {
      await this.registrations.promote(tx, event);
      if (moved) {
        // Нагадування мають прийти вже для нового часу
        await tx.update(registrations).set({ remindedDayAt: null, remindedHoursAt: null }).where(eq(registrations.eventId, event.id));
        for (const to of await this.recipients(tx, event.id)) await this.mail.event('changed', to, event, {}, tx);
      }
    }
    return event;
  }

  /** Наступні дати тієї ж серії */
  private async siblings(tx: Db | Tx, event: EventRow): Promise<EventRow[]> {
    if (!event.seriesId) return [];
    return tx.select().from(events).where(and(eq(events.seriesId, event.seriesId), ne(events.id, event.id), gt(events.startsAt, event.startsAt), gt(events.startsAt, new Date()), ne(events.status, 'cancelled'), isNull(events.deletedAt))).orderBy(asc(events.startsAt));
  }

  private async saveTypes(tx: Tx, eventId: string, list: TicketTypeDto[]) {
    const existing = await this.registrations.types(tx, eventId);
    const keep = new Set(list.flatMap((type) => (type.id ? [type.id] : [])));
    if ([...keep].some((id) => !existing.some((row) => row.id === id))) throw new ApiError(400, 'validation', { ticketTypes: 'invalid' });
    for (const row of existing.filter((type) => !keep.has(type.id))) {
      if (await tx.$count(tickets, eq(tickets.typeId, row.id))) throw new ApiError(400, 'validation', { ticketTypes: 'inUse' });
      await tx.delete(ticketTypes).where(eq(ticketTypes.id, row.id));
    }
    for (const [position, { id, name, price, capacity }] of list.entries()) {
      const row = existing.find((type) => type.id === id);
      if (row && capacity !== null && capacity < row.taken) throw new ApiError(400, 'validation', { [`ticketTypes.${position}.capacity`]: 'belowTaken' });
      if (row) await tx.update(ticketTypes).set({ name, price, capacity, position }).where(eq(ticketTypes.id, row.id));
      else await tx.insert(ticketTypes).values({ eventId, name, price, capacity, position });
    }
  }

  async cancel(user: User, id: string, series = false) {
    const before = await this.owned(user, id);
    if (before.status !== 'published') throw new ApiError(409, 'event_closed');
    const list = [before, ...(series ? await this.siblings(this.db, before) : [])];
    for (const { id: eventId } of list) {
      await this.db.transaction(async (tx) => {
        const locked = await this.registrations.lock(tx, eventId);
        if (locked.status === 'cancelled') return;
        const wasPublic = locked.status === 'published';
        const [event] = await tx.update(events).set({ status: 'cancelled' }).where(eq(events.id, eventId)).returning();
        if (wasPublic) for (const to of await this.recipients(tx, eventId)) await this.mail.event('cancelled', to, event, { path: '/events' }, tx);
      });
    }
    await this.audit.write(user.id, 'event.cancelled', 'event', id, { title: before.title.uk, dates: list.length });
    this.cache.refresh('events');
    return { ok: true, dates: list.length };
  }

  /** Видалення оборотне: подія лише зникає зі списків. Опубліковану спершу треба скасувати. */
  async archive(user: User, id: string, archived: boolean) {
    const event = await this.owned(user, id);
    if (archived && event.status === 'published' && event.endsAt > new Date()) throw new ApiError(409, 'cancel_first');
    await this.db.update(events).set({ deletedAt: archived ? new Date() : null }).where(eq(events.id, id));
    await this.audit.write(user.id, archived ? 'event.archived' : 'event.restored', 'event', id, { title: event.title.uk });
    this.cache.refresh('events');
    return { ok: true };
  }

  async duplicate(user: User, id: string) {
    const source = await this.owned(user, id);
    // Перелічуємо, що НЕ копіюємо: просування, лічильники та зв'язок із серією належать лише оригіналу
    const { id: _i, code: _c, slug: _s, status: _st, taken: _t, views: _v, featured: _f, featuredUntil: _fu, toppedUntil: _tu, seriesId: _si, publishedAt: _p, deletedAt: _d, createdAt: _cr, updatedAt: _u, rejectReason: _r, editedAfterReview: _e, ...rest } = source;
    const types = await this.registrations.types(this.db, id);
    const copy = await this.db.transaction(async (tx) => {
      const [event] = await tx.insert(events).values({ ...rest, slug: await uniqueSlug(tx, 'events', source.title.uk) }).returning();
      await this.saveTypes(tx, event.id, types.map(({ name, price, capacity }) => ({ name, price, capacity })));
      return event;
    });
    await this.audit.write(user.id, 'event.duplicated', 'event', copy.id, { from: id });
    return copy;
  }

  async participants(user: User, id: string) {
    const event = await this.owned(user, id);
    const [orders, seats] = await Promise.all([
      this.db.select({ id: registrations.id, name: users.name, email: users.email, status: registrations.status, code: registrations.code, joinedAt: registrations.joinedAt, quantity: registrations.quantity, amount: registrations.amount, payNote: registrations.payNote, holdUntil: registrations.holdUntil, paidAt: registrations.paidAt })
        .from(registrations).innerJoin(users, eq(users.id, registrations.userId)).where(eq(registrations.eventId, id))
        .orderBy(sql`array_position(array['review','awaiting','confirmed','waitlist','cancelled'], ${registrations.status}::text)`, asc(registrations.joinedAt)),
      this.db.select({ registrationId: tickets.registrationId, holder: tickets.holder, code: tickets.code, price: tickets.price, checkedInAt: tickets.checkedInAt, type: ticketTypes.name })
        .from(tickets).innerJoin(registrations, eq(registrations.id, tickets.registrationId)).leftJoin(ticketTypes, eq(ticketTypes.id, tickets.typeId)).where(eq(registrations.eventId, id)).orderBy(asc(tickets.id)),
    ]);
    const by = new Map<string, typeof seats>();
    for (const seat of seats) by.set(seat.registrationId, [...(by.get(seat.registrationId) ?? []), seat]);
    return { event, items: orders.map(({ id: orderId, ...order }) => ({ ...order, tickets: (by.get(orderId) ?? []).map(({ registrationId: _r, ...seat }) => seat) })) };
  }

  async csv(user: User, id: string) {
    const { items } = await this.participants(user, id);
    await this.audit.write(user.id, 'participants.exported', 'event', id, { orders: items.length });
    // Апостроф не дає Excel виконати ім'я на кшталт «=HYPERLINK(...)» як формулу.
    const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
    const rows = items.flatMap((order) => order.tickets.map((seat) => [seat.holder, order.email, order.status, order.code, seat.code, seat.type?.uk ?? '', String(seat.price), order.joinedAt.toISOString(), seat.checkedInAt?.toISOString() ?? '']));
    return `\uFEFF${[['name', 'email', 'status', 'order', 'ticket', 'type', 'price', 'registered_at', 'checked_in_at'], ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}`;
  }

  async settle(user: User, id: string, code: string, paid: boolean) {
    await this.owned(user, id);
    return this.registrations.settle(user, id, code, paid);
  }

  async message(user: User, id: string, text: string) {
    const event = await this.owned(user, id);
    if (event.status !== 'published') throw new ApiError(409, 'event_closed');
    const profile = await this.db.query.organizers.findFirst({ where: eq(organizers.id, event.organizerId) });
    const recipients = await this.recipients(this.db, id);
    for (const to of recipients) await this.mail.event('message', to, event, { vars: { text, organizer: profile?.name ?? '' } });
    await this.audit.write(user.id, 'event.message', 'event', id, { recipients: recipients.length });
    return { sent: recipients.length };
  }

  /** Короткий список власних майбутніх подій для блоку «Рекомендовані». */
  async picker(user: User) {
    const profile = await this.profile(user);
    return this.db.select({ id: events.id, title: events.title }).from(events)
      .where(and(eq(events.organizerId, profile.id), eq(events.status, 'published'), isNull(events.deletedAt), gte(events.endsAt, new Date()))).orderBy(asc(events.startsAt)).limit(50);
  }

  // ── Помічники на вході ─────────────────────────────────────
  async staff(user: User) {
    const profile = await this.profile(user);
    const [members, invites] = await Promise.all([
      this.db.select({ id: users.id, name: users.name, email: users.email }).from(organizerStaff).innerJoin(users, eq(users.id, organizerStaff.userId)).where(eq(organizerStaff.organizerId, profile.id)).orderBy(users.name),
      this.db.select({ email: staffInvites.email }).from(staffInvites).where(and(eq(staffInvites.organizerId, profile.id), gt(staffInvites.expiresAt, new Date()))).orderBy(staffInvites.email),
    ]);
    return { members, invites };
  }
  async invite(user: User, email: string) {
    const profile = await this.profile(user);
    if (email === user.email) throw new ApiError(400, 'validation', { email: 'invalid' });
    const { members, invites } = await this.staff(user);
    if (members.length + invites.length >= 30) throw new ApiError(409, 'too_many_staff');
    if (members.some((member) => member.email === email)) throw new ApiError(400, 'validation', { email: 'taken' });
    const token = newToken();
    const values = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * 86_400_000) };
    await this.db.insert(staffInvites).values({ ...values, organizerId: profile.id, email }).onConflictDoUpdate({ target: [staffInvites.organizerId, staffInvites.email], set: values });
    await this.mail.send('invite', { email, name: '', locale: user.locale }, { path: `/invite?token=${token}`, vars: { organizer: profile.name } });
    await this.audit.write(user.id, 'staff.invited', 'organizer', profile.id, { email });
    return { ok: true };
  }
  async revoke(user: User, email: string) {
    const profile = await this.profile(user);
    await this.db.delete(staffInvites).where(and(eq(staffInvites.organizerId, profile.id), eq(staffInvites.email, email)));
    await this.db.delete(organizerStaff).where(and(eq(organizerStaff.organizerId, profile.id), inArray(organizerStaff.userId, this.db.select({ id: users.id }).from(users).where(eq(users.email, email)))));
    await this.audit.write(user.id, 'staff.removed', 'organizer', profile.id, { email });
    return { ok: true };
  }
  /** Запрошення діє лише для пошти, на яку його надіслали: перехоплене посилання нічого не дає. */
  async acceptInvite(user: User, token: string) {
    return this.db.transaction(async (tx) => {
      const [invite] = await tx.select().from(staffInvites).where(and(eq(staffInvites.tokenHash, hashToken(token)), gt(staffInvites.expiresAt, new Date()))).for('update');
      if (!invite) throw new ApiError(400, 'bad_token');
      if (invite.email !== user.email) throw new ApiError(403, 'invite_other_email');
      if (!user.emailVerifiedAt) throw new ApiError(403, 'email_not_verified');
      await tx.insert(organizerStaff).values({ organizerId: invite.organizerId, userId: user.id }).onConflictDoNothing();
      await tx.delete(staffInvites).where(eq(staffInvites.tokenHash, invite.tokenHash));
      return { ok: true };
    });
  }

  // ── Просування ─────────────────────────────────────────────
  async promotions(user: User) {
    const profile = await this.profile(user);
    const items = await this.db.select({ id: promotions.id, eventId: promotions.eventId, plan: promotions.plan, price: promotions.price, code: promotions.code, status: promotions.status, endsAt: promotions.endsAt, title: events.title })
      .from(promotions).innerJoin(events, eq(events.id, promotions.eventId)).where(eq(events.organizerId, profile.id)).orderBy(desc(promotions.createdAt)).limit(50);
    return { plans: PLANS, payTo: platformCard(), items };
  }
  async promote(user: User, id: string, plan: Plan) {
    const event = await this.owned(user, id);
    if (event.status !== 'published' || event.deletedAt || event.startsAt <= new Date()) throw new ApiError(409, 'event_closed');
    if (!platformCard()) throw new ApiError(409, 'payments_unavailable');
    const open = await this.db.query.promotions.findFirst({ where: and(eq(promotions.eventId, id), eq(promotions.plan, plan), inArray(promotions.status, ['awaiting', 'review'])) });
    if (open) return open;
    const [row] = await this.db.insert(promotions).values({ eventId: id, plan, price: PLANS[plan].price, code: newCode(8) }).returning();
    await this.audit.write(user.id, 'promotion.ordered', 'event', id, { plan });
    return row;
  }
  async promotionPaid(user: User, promotionId: string) {
    const row = await this.db.query.promotions.findFirst({ where: eq(promotions.id, promotionId) });
    if (!row) throw notFound();
    await this.owned(user, row.eventId);
    await this.db.update(promotions).set({ status: 'review' }).where(and(eq(promotions.id, promotionId), eq(promotions.status, 'awaiting')));
    return { ok: true };
  }

  private async profile(user: User) {
    const row = await this.db.query.organizers.findFirst({ where: eq(organizers.userId, user.id) });
    if (!row) throw new ApiError(403, 'no_organizer_profile');
    return row;
  }

  private async owned(user: User, id: string): Promise<EventRow> {
    const [row] = await this.db.select({ event: events, ownerId: organizers.userId }).from(events)
      .innerJoin(organizers, eq(organizers.id, events.organizerId)).where(eq(events.id, id));
    if (!row) throw notFound();
    if (row.ownerId !== user.id && user.role !== 'admin') throw forbidden();
    return row.event;
  }

  private values(user: User, dto: EventDto) {
    const { submit: _s, seo, startsAt, endsAt, tags, ticketTypes: types, slug: _sl, repeat: _r, series: _se, ...rest } = dto;
    const online = rest.format === 'online';
    return {
      ...rest, cityId: online ? null : rest.cityId, shelter: online ? 'unknown' as const : rest.shelter, startsAt: new Date(startsAt), endsAt: new Date(endsAt),
      // Для кількох видів квитків у списках показуємо найнижчу ціну
      price: types.length ? Math.min(...types.map((type) => type.price)) : rest.price,
      accessibility: [...new Set(rest.accessibility)], tags: [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))],
      ...(user.role === 'admin' && seo ? { seo } : {}),
    };
  }

  private async check(dto: EventDto, organizer: Organizer, before?: EventRow) {
    const fields: Record<string, string> = {};
    const start = new Date(dto.startsAt);
    const minutes = (new Date(dto.endsAt).getTime() - start.getTime()) / 60_000;
    if (minutes <= 0) fields.endsAt = 'beforeStart';
    if (minutes > 31 * 24 * 60) fields.endsAt = 'tooLong';
    if (start <= new Date() && start.getTime() !== before?.startsAt.getTime()) fields.startsAt = 'past';
    if (dto.submit || before?.status === 'published') {
      if (dto.description.uk.length < 40) fields['description.uk'] = 'tooShort';
      if (!dto.summary.uk) fields['summary.uk'] = 'required';
      if (dto.format === 'offline' && !dto.cityId) fields.cityId = 'required';
      if (dto.format === 'offline' && !dto.address.uk) fields['address.uk'] = 'required';
      if (dto.format === 'offline' && dto.shelter === 'unknown') fields.shelter = 'required';
      if (dto.format === 'online' && !dto.onlineUrl) fields.onlineUrl = 'required';
      if ((dto.price > 0 || dto.ticketTypes.some((type) => type.price > 0)) && !organizerCard(organizer)) fields.price = 'needCard';
    }
    const category = await this.db.query.categories.findFirst({ where: eq(categories.id, dto.categoryId) });
    if (!category) fields.categoryId = 'required';
    if (dto.cityId && !(await this.db.query.cities.findFirst({ where: eq(cities.id, dto.cityId) }))) fields.cityId = 'required';
    if (dto.recommended?.length) {
      const [{ n }] = await this.db.select({ n: count() }).from(events).where(and(inArray(events.id, dto.recommended), eq(events.organizerId, organizer.id)));
      if (n !== new Set(dto.recommended).size) fields.recommended = 'invalid';
    }
    if (Object.keys(fields).length) throw new ApiError(400, 'validation', fields);
  }

  private recipients(tx: Db | Tx, eventId: string) {
    return tx.select({ email: users.email, name: users.name, locale: users.locale }).from(registrations)
      .innerJoin(users, eq(users.id, registrations.userId)).where(and(eq(registrations.eventId, eventId), ne(registrations.status, 'cancelled')));
  }
}
