import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { Audit, SiteCache } from '../common/common.module.js';
import { newCode } from '../common/codes.js';
import { ApiError, forbidden, notFound } from '../common/errors.js';
import { HOLD_HOURS, organizerCard } from '../common/payments.js';
import { DB, type Db, type Tx } from '../db/db.module.js';
import { categories, cities, events, organizers, organizerStaff, registrations, savedEvents, tickets, ticketTypes, users, type EventRow, type Registration, type TicketType, type User } from '../db/schema.js';
import { MetricsService } from '../growth/metrics.service.js';
import { MailService, when, type Recipient } from '../mail/mail.service.js';
import type { OrderItemDto, RegisterForEventDto } from './registrations.dto.js';

/** Стани, у яких місця зайняті */
const HOLDING = ['confirmed', 'awaiting', 'review'] as const;
const holds = (status: Registration['status']) => (HOLDING as readonly string[]).includes(status);
const recipient = { email: users.email, name: users.name, locale: users.locale };

@Injectable()
export class RegistrationsService {
  constructor(
    @Inject(DB) private readonly db: Db, private readonly mail: MailService, private readonly cache: SiteCache,
    private readonly metrics: MetricsService, private readonly audit: Audit,
  ) {}

  /**
   * Рядок події блокується на час транзакції, тому останнє місце дістанеться рівно одній людині.
   * Повторний запис повертає наявне замовлення.
   */
  async register(user: User, eventId: string, dto: RegisterForEventDto) {
    const result = await this.db.transaction(async (tx) => {
      const event = await this.lock(tx, eventId);
      const organizer = await tx.query.organizers.findFirst({ where: eq(organizers.id, event.organizerId) });
      if (event.status !== 'published' || event.deletedAt || !organizer || organizer.hidden) throw notFound();
      if (event.startsAt <= new Date()) throw new ApiError(409, 'registration_closed');

      const key = and(eq(registrations.eventId, eventId), eq(registrations.userId, user.id));
      const [existing] = await tx.select().from(registrations).where(key);
      if (existing && existing.status !== 'cancelled') return { order: existing, fresh: false };

      const types = await this.types(tx, eventId);
      const lines = this.lines(event, types, dto.items ?? [{ typeId: null, quantity: 1 }]);
      const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
      const amount = lines.reduce((sum, line) => sum + line.quantity * line.price, 0);
      if (quantity > event.maxPerOrder) throw new ApiError(400, 'too_many_tickets');
      if (amount > 0 && !organizerCard(organizer)) throw new ApiError(409, 'payments_unavailable');

      const fits = (event.capacity === null || event.taken + quantity <= event.capacity)
        && lines.every(({ type, quantity: n }) => !type || type.capacity === null || type.taken + n <= type.capacity);
      const status = !fits ? 'waitlist' as const : amount > 0 ? 'awaiting' as const : 'confirmed' as const;
      const values = {
        status, code: newCode(), joinedAt: new Date(), quantity, amount, holdUntil: status === 'awaiting' ? this.holdUntil(event) : null,
        payNote: '', paidAt: null, remindedDayAt: null, remindedHoursAt: null,
      };
      if (existing) await tx.delete(tickets).where(eq(tickets.registrationId, existing.id));
      const [order] = existing
        ? await tx.update(registrations).set(values).where(key).returning()
        : await tx.insert(registrations).values({ ...values, eventId, userId: user.id }).returning();
      const names = dto.names ?? [];
      const seats = lines.flatMap((line) => Array.from({ length: line.quantity }, () => ({ typeId: line.type?.id ?? null, price: line.price })));
      await tx.insert(tickets).values(seats.map((seat, i) => ({ ...seat, registrationId: order.id, code: newCode(), holder: names[i]?.trim() || user.name })));
      if (fits) await this.shift(tx, eventId, seats, 1);
      await this.notify(tx, user, event, order);
      return { order, fresh: true };
    });
    if (result.fresh) {
      void this.metrics.add('registered').catch(() => undefined);
      this.cache.refresh('events');
    }
    return { status: result.order.status, code: result.order.code };
  }

  async cancel(user: User, eventId: string) {
    await this.db.transaction(async (tx) => {
      const event = await this.lock(tx, eventId);
      const [order] = await tx.select().from(registrations).where(and(eq(registrations.eventId, eventId), eq(registrations.userId, user.id)));
      if (!order || order.status === 'cancelled') throw notFound();
      const used = await tx.$count(tickets, and(eq(tickets.registrationId, order.id), sql`${tickets.checkedInAt} is not null`));
      if (used || event.startsAt <= new Date()) throw new ApiError(409, 'registration_closed');
      await this.release(tx, event, order);
      if (order.amount > 0 && (order.paidAt || order.status === 'review')) {
        const owner = await this.owner(tx, event.organizerId);
        if (owner) await this.mail.event('refund_request', owner, event, { path: `/organizer/events/${eventId}`, vars: { guest: user.name, email: user.email, amount: String(order.amount), code: order.code } }, tx);
      }
    });
    this.cache.refresh('events');
    return { ok: true };
  }

  /** Людина натиснула «Гроші надіслано». Місце тримаємо, доки організатор не перевірить переказ. */
  async claimPaid(user: User, code: string, note = '') {
    await this.db.transaction(async (tx) => {
      const { event, order } = await this.lockOrder(tx, code);
      if (order.userId !== user.id) throw notFound();
      if (order.status === 'review') return;
      if (order.status !== 'awaiting') throw new ApiError(409, 'order_closed');
      await tx.update(registrations).set({ status: 'review', payNote: note, holdUntil: null }).where(eq(registrations.id, order.id));
      const owner = await this.owner(tx, event.organizerId);
      if (owner) await this.mail.event('payment_claimed', owner, event, { path: `/organizer/events/${event.id}`, vars: { guest: user.name, amount: String(order.amount), code: order.code } }, tx);
    });
    return { ok: true };
  }

  /** Рішення організатора щодо переказу. Право на подію перевіряє OrganizerService. */
  async settle(staff: User, eventId: string, code: string, paid: boolean) {
    await this.db.transaction(async (tx) => {
      const { event, order } = await this.lockOrder(tx, code);
      if (event.id !== eventId) throw notFound();
      if (!['awaiting', 'review'].includes(order.status)) throw new ApiError(409, 'order_closed');
      const [buyer] = await tx.select(recipient).from(users).where(eq(users.id, order.userId));
      if (paid) {
        const [updated] = await tx.update(registrations).set({ status: 'confirmed', paidAt: new Date(), holdUntil: null }).where(eq(registrations.id, order.id)).returning();
        await this.notify(tx, buyer, event, updated);
      } else {
        await this.release(tx, event, order);
        await this.mail.event('payment_rejected', buyer, event, { vars: { code: order.code, amount: String(order.amount) } }, tx);
      }
    });
    await this.audit.write(staff.id, paid ? 'payment.confirmed' : 'payment.rejected', 'order', code, { event: eventId });
    if (paid) void this.metrics.add('paid').catch(() => undefined);
    else this.cache.refresh('events');
    return { ok: true };
  }

  /** Звільняє місця, за які не заплатили вчасно. */
  async expireHolds() {
    const late = await this.db.select({ code: registrations.code }).from(registrations).where(and(eq(registrations.status, 'awaiting'), lt(registrations.holdUntil, new Date()))).limit(500);
    for (const { code } of late) {
      await this.db.transaction(async (tx) => {
        const { event, order } = await this.lockOrder(tx, code);
        if (order.status !== 'awaiting' || !order.holdUntil || order.holdUntil > new Date()) return;
        await this.release(tx, event, order);
        const [buyer] = await tx.select(recipient).from(users).where(eq(users.id, order.userId));
        await this.mail.event('hold_expired', buyer, event, { vars: { code: order.code } }, tx);
      });
    }
    if (late.length) this.cache.refresh('events');
  }

  /** Перед видаленням акаунта повертає всі майбутні місця, щоб вони не зависли назавжди. */
  async releaseAll(tx: Tx, userId: string) {
    const rows = await tx.select({ eventId: registrations.eventId, code: registrations.code }).from(registrations).innerJoin(events, eq(events.id, registrations.eventId))
      .where(and(eq(registrations.userId, userId), inArray(registrations.status, [...HOLDING]), sql`${events.endsAt} > now()`)).orderBy(registrations.eventId);
    for (const { code } of rows) {
      const { event, order } = await this.lockOrder(tx, code);
      if (holds(order.status)) await this.release(tx, event, order);
    }
  }

  /**
   * Розбирає чергу по порядку. Замовлення, якому бракує місць події, зупиняє чергу,
   * щоб великі замовлення не чекали вічно; якщо скінчився лише його вид квитка, ідемо далі.
   */
  async promote(tx: Tx, event: EventRow) {
    if (event.status !== 'published' || event.startsAt <= new Date()) return;
    const queue = await tx.select({ order: registrations, user: recipient }).from(registrations).innerJoin(users, eq(users.id, registrations.userId))
      .where(and(eq(registrations.eventId, event.id), eq(registrations.status, 'waitlist'))).orderBy(asc(registrations.joinedAt)).limit(200);
    if (!queue.length) return;
    const types = new Map((await this.types(tx, event.id)).map((type) => [type.id, { ...type }]));
    let taken = (await tx.select({ taken: events.taken }).from(events).where(eq(events.id, event.id)))[0].taken;
    for (const { order, user } of queue) {
      if (event.capacity !== null && taken + order.quantity > event.capacity) break;
      const seats = await tx.select({ typeId: tickets.typeId }).from(tickets).where(eq(tickets.registrationId, order.id));
      const need = new Map<string, number>();
      for (const { typeId } of seats) if (typeId) need.set(typeId, (need.get(typeId) ?? 0) + 1);
      if ([...need].some(([id, n]) => { const type = types.get(id); return type && type.capacity !== null && type.taken + n > type.capacity; })) continue;
      taken += order.quantity;
      for (const [id, n] of need) { const type = types.get(id); if (type) type.taken += n; }
      await this.shift(tx, event.id, seats, 1);
      const [updated] = await tx.update(registrations).set(order.amount > 0 ? { status: 'awaiting', holdUntil: this.holdUntil(event) } : { status: 'confirmed' }).where(eq(registrations.id, order.id)).returning();
      await this.notify(tx, user, event, updated);
    }
  }

  async lock(tx: Tx, eventId: string): Promise<EventRow> {
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for('update');
    if (!event) throw notFound();
    return event;
  }
  /** Завжди спершу подія, потім замовлення: однаковий порядок не дає транзакціям заблокувати одна одну. */
  private async lockOrder(tx: Tx, code: string) {
    const [found] = await tx.select({ eventId: registrations.eventId }).from(registrations).where(eq(registrations.code, code));
    if (!found) throw notFound();
    const event = await this.lock(tx, found.eventId);
    const [order] = await tx.select().from(registrations).where(eq(registrations.code, code)).for('update');
    if (!order) throw notFound();
    return { event, order };
  }

  private async release(tx: Tx, event: EventRow, order: Registration) {
    await tx.update(registrations).set({ status: 'cancelled', holdUntil: null }).where(eq(registrations.id, order.id));
    if (!holds(order.status)) return;
    const seats = await tx.select({ typeId: tickets.typeId }).from(tickets).where(eq(tickets.registrationId, order.id));
    await this.shift(tx, event.id, seats, -1);
    await this.promote(tx, event);
  }

  types(tx: Tx | Db, eventId: string) {
    return tx.select().from(ticketTypes).where(eq(ticketTypes.eventId, eventId)).orderBy(asc(ticketTypes.position), asc(ticketTypes.id));
  }

  /** Ціну беремо лише з бази: сума від браузера ні на що не впливає. */
  private lines(event: EventRow, types: TicketType[], items: OrderItemDto[]) {
    if (new Set(items.map((item) => item.typeId)).size !== items.length) throw new ApiError(400, 'validation', { items: 'invalid' });
    return items.map(({ typeId, quantity }) => {
      const type = types.find((row) => row.id === typeId);
      if (types.length ? !type : typeId !== null) throw new ApiError(400, 'validation', { items: 'required' });
      return { type, quantity, price: type ? type.price : event.price };
    });
  }

  private holdUntil(event: EventRow) { return new Date(Math.min(Date.now() + HOLD_HOURS * 3_600_000, event.startsAt.getTime())); }

  private async shift(tx: Tx, eventId: string, seats: { typeId: string | null }[], sign: 1 | -1) {
    await tx.update(events).set({ taken: sql`${events.taken} + ${sign * seats.length}`, updatedAt: sql`${events.updatedAt}` }).where(eq(events.id, eventId));
    const by = new Map<string, number>();
    for (const { typeId } of seats) if (typeId) by.set(typeId, (by.get(typeId) ?? 0) + sign);
    for (const [id, n] of by) await tx.update(ticketTypes).set({ taken: sql`${ticketTypes.taken} + ${n}` }).where(eq(ticketTypes.id, id));
  }

  private async notify(tx: Tx, to: Recipient, event: EventRow, order: Registration) {
    const path = `/account/tickets/${order.code}`;
    if (order.status === 'confirmed') {
      const codes = (await tx.select({ code: tickets.code }).from(tickets).where(eq(tickets.registrationId, order.id)).orderBy(asc(tickets.id))).map((row) => row.code);
      await this.mail.event('ticket', to, event, { path, qr: codes, vars: { code: order.code, count: String(order.quantity), stream: this.mail.stream(event, to.locale) } }, tx);
    } else if (order.status === 'awaiting') {
      await this.mail.event('payment', to, event, { path, vars: { amount: String(order.amount), code: order.code, until: when(order.holdUntil!, to.locale) } }, tx);
    } else if (order.status === 'waitlist') {
      await this.mail.event('waitlist', to, event, {}, tx);
    }
  }
  private async owner(tx: Tx, organizerId: string): Promise<Recipient | undefined> {
    const [row] = await tx.select(recipient).from(organizers).innerJoin(users, eq(users.id, organizers.userId)).where(eq(organizers.id, organizerId));
    return row;
  }

  /** Живий стан для кнопки реєстрації: сторінка події кешується, а це — ні. */
  async state(user: User | undefined, eventId: string) {
    const [event] = await this.db.select({ capacity: events.capacity, taken: events.taken }).from(events).innerJoin(organizers, eq(organizers.id, events.organizerId))
      .where(and(eq(events.id, eventId), inArray(events.status, ['published', 'cancelled']), isNull(events.deletedAt), eq(organizers.hidden, false)));
    if (!event) throw notFound();
    const [types, order, saved] = await Promise.all([
      this.types(this.db, eventId),
      user && this.db.query.registrations.findFirst({ where: and(eq(registrations.eventId, eventId), eq(registrations.userId, user.id)) }),
      user && this.db.query.savedEvents.findFirst({ where: and(eq(savedEvents.eventId, eventId), eq(savedEvents.userId, user.id)) }),
    ]);
    return {
      signedIn: Boolean(user), ...event, saved: Boolean(saved),
      types: types.map((type) => ({ id: type.id, left: type.capacity === null ? null : type.capacity - type.taken })),
      registration: order && order.status !== 'cancelled' ? { status: order.status, code: order.code, quantity: order.quantity } : null,
    };
  }

  async save(user: User, eventId: string, saved: boolean) {
    const event = await this.db.query.events.findFirst({ where: and(eq(events.id, eventId), eq(events.status, 'published')) });
    if (!event && saved) throw notFound();
    if (saved) await this.db.insert(savedEvents).values({ userId: user.id, eventId }).onConflictDoNothing();
    else await this.db.delete(savedEvents).where(and(eq(savedEvents.userId, user.id), eq(savedEvents.eventId, eventId)));
    return { saved };
  }

  private readonly brief = {
    id: events.id, slug: events.slug, status: events.status, title: events.title, startsAt: events.startsAt, endsAt: events.endsAt,
    format: events.format, venue: events.venue, address: events.address, price: events.price,
    image: events.image, imageAlt: events.imageAlt, suspended: organizers.hidden,
  };
  private readonly category = { slug: categories.slug, name: categories.name };
  private readonly city = { slug: cities.slug, name: cities.name, locative: cities.locative };

  async mine(user: User) {
    const came = sql<number>`(select count(*)::int from ${tickets} t where t.registration_id = "registrations"."id" and t.checked_in_at is not null)`;
    const [items, saved] = await Promise.all([
      this.db.select({ status: registrations.status, code: registrations.code, quantity: registrations.quantity, amount: registrations.amount, came, event: this.brief, category: this.category, city: this.city })
        .from(registrations).innerJoin(events, eq(events.id, registrations.eventId)).innerJoin(organizers, eq(organizers.id, events.organizerId)).innerJoin(categories, eq(categories.id, events.categoryId)).leftJoin(cities, eq(cities.id, events.cityId))
        .where(and(eq(registrations.userId, user.id), sql`${registrations.status} <> 'cancelled'`)).orderBy(asc(events.startsAt)),
      this.db.select({ event: this.brief, category: this.category, city: this.city }).from(savedEvents)
        .innerJoin(events, eq(events.id, savedEvents.eventId)).innerJoin(organizers, eq(organizers.id, events.organizerId)).innerJoin(categories, eq(categories.id, events.categoryId)).leftJoin(cities, eq(cities.id, events.cityId))
        .where(and(eq(savedEvents.userId, user.id), eq(organizers.hidden, false))).orderBy(desc(savedEvents.createdAt)),
    ]);
    return {
      items: items.map(({ category, city, event, ...row }) => ({ ...row, event: { ...event, category, city } })),
      saved: saved.map(({ event, category, city }) => ({ ...event, category, city })),
    };
  }

  async order(user: User, code: string) {
    const [row] = await this.db.select({
      order: registrations, event: { ...this.brief, onlineUrl: events.onlineUrl }, category: this.category, city: this.city, organizer: organizers,
    }).from(registrations).innerJoin(events, eq(events.id, registrations.eventId)).innerJoin(organizers, eq(organizers.id, events.organizerId))
      .innerJoin(categories, eq(categories.id, events.categoryId)).leftJoin(cities, eq(cities.id, events.cityId))
      .where(and(eq(registrations.code, code), eq(registrations.userId, user.id)));
    if (!row || row.order.status === 'cancelled') throw notFound();
    const { order, event, organizer } = row;
    const confirmed = order.status === 'confirmed';
    const seats = await this.db.select({ code: tickets.code, holder: tickets.holder, price: tickets.price, checkedInAt: tickets.checkedInAt, type: ticketTypes.name })
      .from(tickets).leftJoin(ticketTypes, eq(ticketTypes.id, tickets.typeId)).where(eq(tickets.registrationId, order.id)).orderBy(asc(tickets.id));
    return {
      status: order.status, code: order.code, quantity: order.quantity, amount: order.amount, holdUntil: order.holdUntil, paid: Boolean(order.paidAt),
      event: { ...event, onlineUrl: confirmed ? event.onlineUrl : '', category: row.category, city: row.city },
      organizer: { name: organizer.name, slug: organizer.slug, contactEmail: organizer.contactEmail, contactPhone: organizer.contactPhone },
      payTo: order.status === 'awaiting' ? organizerCard(organizer) : null,
      // До підтвердження QR-коду не існує навіть у відповіді API
      tickets: seats.map((seat) => (confirmed ? seat : { ...seat, code: '' })),
    };
  }

  /** Перевірка квитка на вході: організатор цієї події, його помічник або адміністратор. */
  async checkin(staff: User, code: string, confirm: boolean) {
    const [row] = await this.db.select({ ticket: tickets, type: ticketTypes.name, orderStatus: registrations.status, title: events.title, startsAt: events.startsAt, eventStatus: events.status, organizerId: organizers.id, ownerId: organizers.userId, hidden: organizers.hidden })
      .from(tickets).innerJoin(registrations, eq(registrations.id, tickets.registrationId)).innerJoin(events, eq(events.id, registrations.eventId))
      .innerJoin(organizers, eq(organizers.id, events.organizerId)).leftJoin(ticketTypes, eq(ticketTypes.id, tickets.typeId)).where(eq(tickets.code, code.toUpperCase()));
    if (!row) throw notFound();
    if (staff.role !== 'admin' && row.ownerId !== staff.id) {
      const helper = await this.db.query.organizerStaff.findFirst({ where: and(eq(organizerStaff.organizerId, row.organizerId), eq(organizerStaff.userId, staff.id)) });
      if (!helper || row.hidden) throw forbidden();
    }
    const view = { holder: row.ticket.holder, type: row.type, title: row.title, startsAt: row.startsAt, code: row.ticket.code };
    if (row.orderStatus !== 'confirmed' || row.eventStatus !== 'published') return { ...view, result: 'invalid' as const };
    if (row.ticket.checkedInAt) return { ...view, result: 'used' as const, checkedInAt: row.ticket.checkedInAt };
    if (!confirm) return { ...view, result: 'valid' as const };
    // Умова в самому UPDATE: два сканери одночасно не пропустять один квиток двічі.
    const [updated] = await this.db.update(tickets).set({ checkedInAt: new Date() }).where(and(eq(tickets.id, row.ticket.id), isNull(tickets.checkedInAt))).returning();
    return { ...view, result: updated ? 'accepted' as const : 'used' as const, checkedInAt: updated?.checkedInAt };
  }

  /** Чи показувати людині сканер: власник, помічник або адміністратор */
  async canScan(user: User) {
    if (user.role !== 'user') return true;
    return Boolean(await this.db.query.organizerStaff.findFirst({ where: eq(organizerStaff.userId, user.id) }));
  }
}
