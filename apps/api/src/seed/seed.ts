import { eq, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../auth/password.js';
import { fromKyiv as kyivAt, shift, toKyiv } from '../common/kyiv.js';
import { slugify } from '../common/slug.js';
import { createPool } from '../db/db.module.js';
import * as s from '../db/schema.js';
import { CATEGORIES, CITIES, PAGES } from './base.js';
import { DEMO_ARTICLES, DEMO_EVENTS, DEMO_ORGANIZERS } from './demo.js';

const flags = process.argv.slice(2);
const pool = createPool();
const db = drizzle(pool, { schema: s });
const DEMO_USERS = like(s.users.email, '%@demo.local');

/** Категорії та тексти сторінок. Повторний запуск не затирає змін з адмін-панелі. */
async function base() {
  for (const [position, category] of CATEGORIES.entries()) {
    const seo: s.Seo = {
      uk: { title: `${category.name.uk}: події в Україні`, description: category.intro.uk, body: category.intro.uk },
      en: { title: `${category.name.en} events in Ukraine`, description: category.intro.en, body: category.intro.en },
    };
    await db.insert(s.categories).values({ slug: category.slug, name: category.name, position, seo }).onConflictDoNothing();
    const parent = (await db.query.categories.findFirst({ where: eq(s.categories.slug, category.slug) }))!;
    for (const [index, child] of (category.children ?? []).entries()) {
      await db.insert(s.categories).values({ ...child, parentId: parent.id, position: index }).onConflictDoNothing();
    }
  }
  await db.insert(s.cities).values(CITIES.map((city, position) => ({ ...city, position }))).onConflictDoNothing();
  for (const [key, content] of Object.entries(PAGES)) await db.insert(s.pages).values({ key, content }).onConflictDoNothing();
}

async function removeDemo() {
  await db.delete(s.articles).where(eq(s.articles.author, 'Демо-редакція'));
  await db.delete(s.users).where(DEMO_USERS);
}

/** «Через N днів о HH:MM за Києвом». */
const kyiv = (day: number, time: string) => kyivAt(toKyiv(new Date(Date.now() + day * 86_400_000)).day, time);

async function demo() {
  const password = process.env.DEMO_PASSWORD || randomBytes(9).toString('base64url');
  const passwordHash = await hashPassword(password);
  // На вигадані адреси листи не надсилаємо
  const verified = { passwordHash, emailVerifiedAt: new Date(), reminders: false, digest: false };
  const orgs = new Map<string, string>();
  for (const item of DEMO_ORGANIZERS) {
    const [user] = await db.insert(s.users).values({ email: item.email, name: item.person, role: 'organizer', ...verified }).returning();
    const [org] = await db.insert(s.organizers).values({ userId: user.id, slug: slugify(item.name), name: item.name, description: item.description, contactEmail: item.email }).returning();
    orgs.set(item.key, org.id);
  }
  const guests = await db.insert(s.users).values(Array.from({ length: 65 }, (_, i) => ({ email: `guest${i + 1}@demo.local`, name: `Гість ${i + 1}`, ...verified }))).returning();
  const places = new Map((await db.select().from(s.cities)).map((c) => [c.slug, c.id]));
  const cats = new Map((await db.select().from(s.categories)).map((c) => [c.slug, c.id]));

  for (const item of DEMO_EVENTS) {
    const seriesId = item.weeks ? randomUUID() : null;
    for (let week = 0; week < (item.weeks ?? 1); week++) {
    const startsAt = shift(kyiv(item.day, item.at), 'week', week);
    const came = week ? Math.round(item.guests / (week + 2)) : item.guests;
    const [event] = await db.insert(s.events).values({
      slug: slugify(item.title.uk) + (week ? `-${toKyiv(startsAt).day}` : ''), seriesId, organizerId: orgs.get(item.org)!, categoryId: cats.get(item.cat)!, status: 'published', publishedAt: new Date(),
      title: item.title, summary: item.summary, description: item.description, terms: item.terms, program: item.program, speakers: item.speakers,
      startsAt, endsAt: new Date(startsAt.getTime() + item.hours * 3_600_000), format: item.online ? 'online' : 'offline', onlineUrl: item.online ?? '',
      cityId: item.city ? places.get(item.city) : null, venue: item.venue, address: item.address, language: item.language, ageLimit: item.age, capacity: item.capacity, taken: came,
      shelter: item.shelter, shelterNote: item.shelterNote, accessibility: item.access, toppedUntil: item.topped ? new Date(Date.now() + 30 * 86_400_000) : null,
      price: item.types ? Math.min(...item.types.map((type) => type.price)) : item.price, tags: item.tags, featured: item.featured && !week, views: came * 7 + 13,
    }).returning();
    const types = item.types ? await db.insert(s.ticketTypes).values(item.types.map((type, position) => ({ ...type, eventId: event.id, position, taken: position ? 0 : came }))).returning() : [];
    if (!came) continue;
    const price = types[0]?.price ?? item.price ?? 0;
    const orders = await db.insert(s.registrations).values(guests.slice(0, came).map((guest, i) => ({
      amount: price, paidAt: price ? new Date() : null,
      eventId: event.id, userId: guest.id, status: 'confirmed' as const, code: `DEMO${randomBytes(5).toString('hex').toUpperCase()}`, joinedAt: new Date(Date.now() - ((i * 7) % 28) * 86_400_000),
    }))).returning();
    await db.insert(s.tickets).values(orders.map((order, i) => ({ registrationId: order.id, typeId: types[0]?.id ?? null, holder: guests[i].name, price, code: `${order.code}A` })));
    }
  }
  for (const item of DEMO_ARTICLES) {
    const publishedAt = new Date(Date.now() - item.ago * 86_400_000);
    await db.insert(s.articles).values({ slug: slugify(item.title.uk), title: item.title, excerpt: item.excerpt, body: item.body, author: 'Демо-редакція', categoryId: cats.get(item.cat), published: true, publishedAt, updatedAt: publishedAt });
  }
  console.log(`Демо-дані додано. Вхід організатора: kod@demo.local, пароль: ${password}`);
}

await base();
console.log('Категорії та тексти сторінок готові.');
if (flags.includes('--demo') || flags.includes('--remove-demo')) await removeDemo();
if (flags.includes('--demo')) await demo();
else if (flags.includes('--remove-demo')) console.log('Демо-дані видалено.');
await pool.end();
