import { and, eq, sql } from 'drizzle-orm';
import type { Db, Tx } from '../db/db.module.js';
import { articles, categories, events, organizers, slugRedirects } from '../db/schema.js';
import { ApiError } from './errors.js';
import { slugify } from './slug.js';

/** Події й категорії живуть за однією адресою /events/…, тому їхні slug не повинні збігатися. */
export async function uniqueSlug(db: Db | Tx, kind: 'events' | 'organizers' | 'articles', title: string) {
  const base = slugify(title) || kind.slice(0, -1);
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const tables = kind === 'events' ? [events, categories] : kind === 'organizers' ? [organizers] : [articles];
    const taken = await Promise.all(tables.map((t) => db.select({ one: sql`1` }).from(t).where(eq(t.slug, slug)).limit(1)));
    // Стара адреса чужої сторінки теж зайнята: з неї працює перенаправлення
    if (kind !== 'organizers') taken.push(await db.select({ one: sql`1` }).from(slugRedirects).where(and(eq(slugRedirects.kind, kind === 'events' ? 'event' : 'article'), eq(slugRedirects.slug, slug))).limit(1));
    if (taken.every((rows) => !rows.length)) return slug;
  }
}

/** Змінює адресу сторінки й залишає перенаправлення зі старої. */
export async function changeSlug(tx: Db | Tx, kind: 'event' | 'article', id: string, from: string, to: string, wasPublic: boolean) {
  if (from === to) return;
  const table = kind === 'event' ? events : articles;
  const free = await uniqueSlug(tx, kind === 'event' ? 'events' : 'articles', to);
  const own = await tx.query.slugRedirects.findFirst({ where: and(eq(slugRedirects.kind, kind), eq(slugRedirects.slug, to), eq(slugRedirects.targetId, id)) });
  if (free !== to && !own) throw new ApiError(400, 'validation', { slug: 'taken' });
  if (own) await tx.delete(slugRedirects).where(and(eq(slugRedirects.kind, kind), eq(slugRedirects.slug, to)));
  await tx.update(table).set({ slug: to }).where(eq(table.id, id));
  if (wasPublic) await tx.insert(slugRedirects).values({ kind, slug: from, targetId: id }).onConflictDoUpdate({ target: [slugRedirects.kind, slugRedirects.slug], set: { targetId: id } });
}
