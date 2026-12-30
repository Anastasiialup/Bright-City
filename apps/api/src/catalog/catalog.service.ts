import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { categories, cities, events, organizers, slugRedirects, ticketTypes, type Category, type Organizer } from '../db/schema.js';
import type { DaysQuery, EventQuery } from './catalog.dto.js';
import { ringNext } from './ring.js';

/** Поля картки. Посилання на трансляцію сюди не входить: його бачать лише зареєстровані. */
const card = {
  id: events.id, code: events.code, slug: events.slug, status: events.status, title: events.title, summary: events.summary,
  startsAt: events.startsAt, endsAt: events.endsAt, format: events.format, city: { slug: cities.slug, name: cities.name, locative: cities.locative }, venue: events.venue,
  capacity: events.capacity, taken: events.taken, price: events.price, image: events.image, imageAlt: events.imageAlt,
  shelter: events.shelter, accessibility: events.accessibility, hasTypes: sql<boolean>`exists (select 1 from ${ticketTypes} tt where tt.event_id = "events"."id" and tt.price <> "events"."price")`,
  promoted: sql<boolean>`coalesce(greatest(${events.featuredUntil}, ${events.toppedUntil}) > now(), false)`,
  moreDates: sql<number>`(select count(*)::int from ${events} s where s.series_id = "events"."series_id" and s.id <> "events"."id" and s.status = 'published' and s.deleted_at is null and s.starts_at > "events"."starts_at")`,
  updatedAt: events.updatedAt,
  category: { slug: categories.slug, name: categories.name, parentId: categories.parentId },
  organizer: { slug: organizers.slug, name: organizers.name },
};

/** % і _ у пошуку мають означати самі себе. */
const like = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;

@Injectable()
export class CatalogService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private cards() {
    return this.db.select(card).from(events)
      .innerJoin(categories, eq(categories.id, events.categoryId))
      .innerJoin(organizers, eq(organizers.id, events.organizerId))
      .leftJoin(cities, eq(cities.id, events.cityId));
  }
  private visible() { return sql`not exists (select 1 from ${organizers} ho where ho.id = ${events.organizerId} and ho.hidden)`; }
  private live() { return and(eq(events.status, 'published'), isNull(events.deletedAt), this.visible()); }
  private upcoming() { return and(this.live(), gte(events.endsAt, new Date())); }

  /** Міста з кількістю майбутніх подій. Порожні теж потрібні: їх показує вибір міста. */
  cities() {
    return this.db.select({
      id: cities.id, slug: cities.slug, name: cities.name, locative: cities.locative, position: cities.position, seo: cities.seo, total: count(events.id),
    }).from(cities).leftJoin(events, and(eq(events.cityId, cities.id), this.upcoming())).groupBy(cities.id).orderBy(asc(cities.position), asc(cities.slug));
  }

  /** Скільки подій у кожен день (за Києвом). Подія, що вже триває, рахується за перший день періоду. */
  async days({ from, to, city }: DaysQuery) {
    const day = sql<string>`to_char(greatest((${events.startsAt} at time zone 'Europe/Kiev')::date, ${from}::date), 'YYYY-MM-DD')`;
    const rows = await this.db.select({ day, total: count() }).from(events).leftJoin(cities, eq(cities.id, events.cityId))
      .where(and(this.upcoming(), sql`(${events.startsAt} at time zone 'Europe/Kiev')::date <= ${to}::date`, city ? eq(cities.slug, city) : undefined)).groupBy(sql`1`);
    return Object.fromEntries(rows.map((row) => [row.day, row.total]));
  }

  categories(city?: string) {
    const here = city ? sql`and e.city_id = (select ct.id from ${cities} ct where ct.slug = ${city})` : sql``;
    return this.db.select({
      id: categories.id, parentId: categories.parentId, slug: categories.slug, name: categories.name, seo: categories.seo, position: categories.position,
      total: sql<number>`(select count(*)::int from ${events} e where e.category_id in (select c.id from ${categories} c where c.id = "categories"."id" or c.parent_id = "categories"."id") and e.status = 'published' and e.deleted_at is null and e.ends_at >= now() and not exists (select 1 from ${organizers} ho where ho.id = e.organizer_id and ho.hidden) ${here})`,
    }).from(categories).orderBy(asc(categories.position), asc(categories.slug));
  }

  async list(query: EventQuery) {
    const locale = query.locale === 'en' ? 'en' : 'uk';
    const where: (SQL | undefined)[] = [this.live(), gte(events.endsAt, query.from ? new Date(query.from) : new Date())];
    if (query.to) where.push(lte(events.startsAt, new Date(query.to)));
    if (query.category) {
      const tree = await this.db.select({ id: categories.id, parentId: categories.parentId, slug: categories.slug }).from(categories);
      const root = tree.find((c) => c.slug === query.category);
      const ids = tree.filter((c) => root && (c.id === root.id || c.parentId === root.id)).map((c) => c.id);
      where.push(ids.length ? inArray(events.categoryId, ids) : sql`false`);
    }
    if (query.organizer) where.push(eq(organizers.slug, query.organizer));
    if (query.city) where.push(eq(cities.slug, query.city));
    if (query.format) where.push(eq(events.format, query.format));
    if (query.price) where.push(query.price === 'free' ? eq(events.price, 0) : sql`${events.price} > 0`);
    if (query.seats) {
      const free = sql`(${events.capacity} is null or ${events.taken} < ${events.capacity})`;
      where.push(query.seats === 'available' ? free : sql`not ${free}`);
    }
    if (query.featured) where.push(sql`(${events.featured} or ${events.featuredUntil} > now())`);
    if (query.shelter) where.push(inArray(events.shelter, ['inside', 'nearby']));
    if (query.accessible) where.push(sql`'wheelchair' = any(${events.accessibility})`);
    // Щотижнева подія не повинна зайняти весь список: без вибраних дат показуємо лише найближчу
    if (!query.from && !query.to) {
      where.push(sql`not exists (select 1 from ${events} s where s.series_id = ${events.seriesId} and s.starts_at < ${events.startsAt} and s.ends_at >= now() and s.status = 'published' and s.deleted_at is null)`);
    }
    if (query.tag) where.push(sql`${query.tag} = any(${events.tags})`);
    for (const word of (query.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
      const w = like(word);
      where.push(or(
        sql`${events.title}->>'uk' ilike ${w}`, sql`${events.title}->>'en' ilike ${w}`,
        sql`${events.summary}->>'uk' ilike ${w}`, sql`${events.summary}->>'en' ilike ${w}`,
        sql`${cities.name}->>'uk' ilike ${w}`, sql`${cities.name}->>'en' ilike ${w}`, sql`${organizers.name} ilike ${w}`,
        sql`${categories.name}->>'uk' ilike ${w}`, sql`${categories.name}->>'en' ilike ${w}`,
        sql`array_to_string(${events.tags}, ' ') ilike ${w}`,
      ));
    }
    const order = query.sort === 'title' ? [asc(sql`coalesce(nullif(${events.title}->>${sql.raw(`'${locale}'`)}, ''), ${events.title}->>'uk')`)]
      : query.sort === 'popular' ? [desc(events.taken), desc(events.views)] : [sql`coalesce(${events.toppedUntil} > now(), false) desc`, asc(events.startsAt)];
    const condition = and(...where);
    const [items, [{ total }]] = await Promise.all([
      this.cards().where(condition).orderBy(...order, asc(events.code)).limit(query.limit).offset((query.page - 1) * query.limit),
      this.db.select({ total: count() }).from(events)
        .innerJoin(categories, eq(categories.id, events.categoryId))
        .innerJoin(organizers, eq(organizers.id, events.organizerId))
        .leftJoin(cities, eq(cities.id, events.cityId)).where(condition),
    ]);
    return { items, total, page: query.page, pages: Math.max(1, Math.ceil(total / query.limit)) };
  }

  async facets(city?: string) {
    return {
      organizers: await this.db.selectDistinct({ slug: organizers.slug, name: organizers.name }).from(events)
        .innerJoin(organizers, eq(organizers.id, events.organizerId)).leftJoin(cities, eq(cities.id, events.cityId))
        .where(and(this.upcoming(), city ? eq(cities.slug, city) : undefined)).orderBy(organizers.name),
    };
  }

  /** /events/:slug — це категорія, подія або «організатор-категорія». */
  async resolve(slug: string) {
    const category = await this.db.query.categories.findFirst({ where: eq(categories.slug, slug) });
    if (category) return { type: 'category' as const, category };
    const event = await this.event(slug);
    if (event) return { type: 'event' as const, event };
    const old = await this.db.query.slugRedirects.findFirst({ where: and(eq(slugRedirects.kind, 'event'), eq(slugRedirects.slug, slug)) });
    const target = old && (await this.db.query.events.findFirst({ where: eq(events.id, old.targetId) }));
    if (target && target.status !== 'draft' && target.status !== 'pending') return { type: 'redirect' as const, slug: target.slug };
    const [pair] = await this.db.select({ category: categories, organizer: { slug: organizers.slug, name: organizers.name, description: organizers.description } })
      .from(organizers).innerJoin(categories, sql`${organizers.slug} || '-' || ${categories.slug} = ${slug} and not ${organizers.hidden}`).limit(1);
    return pair ? { type: 'organizer-category' as const, ...pair } : null;
  }

  async event(slug: string) {
    const [row] = await this.db.select({ event: events, category: categories, organizer: organizers, city: { slug: cities.slug, name: cities.name, locative: cities.locative } }).from(events)
      .innerJoin(categories, eq(categories.id, events.categoryId))
      .innerJoin(organizers, eq(organizers.id, events.organizerId))
      .leftJoin(cities, eq(cities.id, events.cityId))
      .where(and(eq(events.slug, slug), inArray(events.status, ['published', 'cancelled']), isNull(events.deletedAt), eq(organizers.hidden, false)));
    if (!row) return null;
    const { onlineUrl, rejectReason: _r, editedAfterReview: _e, recommended, cityId, featuredUntil: _fu, toppedUntil: _tu, ...event } = row.event;
    const organizer = this.publicOrganizer(row.organizer);
    const [similar, picked, byOrganizer, types, dates] = await Promise.all([
      this.similar(row.event.id, row.category, cityId),
      recommended.length ? this.cards().where(and(this.upcoming(), inArray(events.id, recommended))) : [],
      this.cards().where(and(this.upcoming(), eq(events.organizerId, row.organizer.id), ne(events.id, row.event.id), event.seriesId ? sql`${events.seriesId} is distinct from ${event.seriesId}` : undefined)).orderBy(asc(events.startsAt)).limit(3),
      this.db.select({ id: ticketTypes.id, name: ticketTypes.name, price: ticketTypes.price, capacity: ticketTypes.capacity, taken: ticketTypes.taken }).from(ticketTypes).where(eq(ticketTypes.eventId, event.id)).orderBy(asc(ticketTypes.position), asc(ticketTypes.id)),
      event.seriesId ? this.db.select({ slug: events.slug, startsAt: events.startsAt, capacity: events.capacity, taken: events.taken }).from(events).where(and(this.upcoming(), eq(events.seriesId, event.seriesId), ne(events.id, event.id))).orderBy(asc(events.startsAt)).limit(12) : [],
    ]);
    const parent = row.category.parentId
      ? await this.db.query.categories.findFirst({ where: eq(categories.id, row.category.parentId) }) : undefined;
    return {
      ...event, city: row.city, hasStream: Boolean(onlineUrl), organizer, similar, recommended: picked, byOrganizer, ticketTypes: types, otherDates: dates,
      category: { slug: row.category.slug, name: row.category.name },
      parentCategory: parent ? { slug: parent.slug, name: parent.name } : null,
    };
  }

  /** Кільце в межах теми й міста (для онлайн-подій — серед онлайн), щоб не радити концерт за 500 км. */
  private async similar(id: string, category: Category, cityId: string | null) {
    const ring = await this.db.select({ id: events.id }).from(events)
      .where(and(this.upcoming(), eq(events.categoryId, category.id), cityId ? eq(events.cityId, cityId) : isNull(events.cityId))).orderBy(asc(events.code));
    const ids = ringNext(ring, id).map((item) => item.id);
    if (!ids.length) return [];
    const rows = await this.cards().where(inArray(events.id, ids));
    return ids.flatMap((key) => rows.filter((row) => row.id === key));
  }

  /** Перелічуємо дозволене, а не заборонене: нове приватне поле не потрапить на сайт випадково. */
  private publicOrganizer({ id, slug, name, description, website, contactEmail, contactPhone }: Organizer) {
    return { id, slug, name, description, website, contactEmail, contactPhone };
  }

  async organizer(slug: string) {
    const row = await this.db.query.organizers.findFirst({ where: and(eq(organizers.slug, slug), eq(organizers.hidden, false)) });
    if (!row) return null;
    const organizer = this.publicOrganizer(row);
    const [{ total }] = await this.db.select({ total: count() }).from(events).where(and(this.live(), eq(events.organizerId, row.id)));
    return { ...organizer, total };
  }

  organizers() {
    return this.db.select({ slug: organizers.slug, name: organizers.name, upcoming: count(events.id) }).from(organizers)
      .innerJoin(events, and(eq(events.organizerId, organizers.id), this.upcoming()))
      .groupBy(organizers.id).orderBy(desc(count(events.id)), organizers.name).limit(24);
  }

  /** Лише адреси та дати для sitemap.xml. */
  async sitemap() {
    const [eventRows, organizerRows, pairs, cityTopics] = await Promise.all([
      this.db.select({ slug: events.slug, updatedAt: events.updatedAt, en: sql<boolean>`${events.title}->>'en' <> '' and ${events.description}->>'en' <> ''` })
        .from(events).where(this.live()).orderBy(desc(events.startsAt)).limit(20_000),
      this.db.selectDistinct({ slug: organizers.slug }).from(organizers).innerJoin(events, and(eq(events.organizerId, organizers.id), this.live())),
      this.db.selectDistinct({ organizer: organizers.slug, category: categories.slug }).from(events)
        .innerJoin(organizers, eq(organizers.id, events.organizerId))
        .innerJoin(categories, eq(categories.id, events.categoryId)).where(this.upcoming()),
      this.db.select({ city: cities.slug, category: categories.slug, parentId: categories.parentId }).from(events)
        .innerJoin(cities, eq(cities.id, events.cityId)).innerJoin(categories, eq(categories.id, events.categoryId))
        .where(this.upcoming()).groupBy(cities.slug, categories.slug, categories.parentId),
    ]);
    // Сторінка «Музика у Львові» існує й тоді, коли подія лежить у підтемі «Концерти»
    const slugs = new Map((await this.db.select({ id: categories.id, slug: categories.slug }).from(categories)).map((row) => [row.id, row.slug]));
    const topics = new Set(cityTopics.flatMap((row) => [`${row.city}/${row.category}`, ...(row.parentId ? [`${row.city}/${slugs.get(row.parentId)}`] : [])]));
    return { events: eventRows, organizers: organizerRows, pairs, cityTopics: [...topics].sort() };
  }

  /** Картки для вибраних подій у заданому порядку */
  async byIds(ids: string[]) {
    if (!ids.length) return [];
    const rows = await this.cards().where(and(this.upcoming(), inArray(events.id, ids)));
    return ids.flatMap((id) => rows.filter((row) => row.id === id));
  }
  upcomingFilter() { return this.upcoming(); }

  async view(id: string) {
    // Лічильник не є редагуванням, тому updated_at лишаємо як був.
    await this.db.update(events).set({ views: sql`${events.views} + 1`, updatedAt: sql`${events.updatedAt}` }).where(and(eq(events.id, id), this.live()));
  }
}
