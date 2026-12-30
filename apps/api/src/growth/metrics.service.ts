import { Inject, Injectable } from '@nestjs/common';
import { and, desc, gte, ne, sql } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { metrics } from '../db/schema.js';
import { toKyiv } from '../common/kyiv.js';

/** Шлях до квитка: де саме люди зупиняються */
export const FUNNEL = ['event_view', 'register_open', 'auth_view', 'signup', 'registered', 'paid'] as const;
/** Ці кроки рахує браузер. Решту пише лише сервер, щоб їх не можна було накрутити. */
export const CLIENT_STEPS = ['visit', 'event_view', 'register_open', 'auth_view'] as const;
const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, 'google'], [/(^|\.)bing\.com$|duckduckgo\.com$/, 'search'], [/facebook\.com$|fb\.com$/, 'facebook'], [/instagram\.com$/, 'instagram'],
  [/(^|\.)t\.me$|telegram\./, 'telegram'], [/viber\.com$/, 'viber'], [/tiktok\.com$/, 'tiktok'], [/youtube\.com$/, 'youtube'],
];

@Injectable()
export class MetricsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async add(name: string, key = '') {
    await this.db.insert(metrics).values({ day: toKyiv(new Date()).day, name, key, count: 1 })
      .onConflictDoUpdate({ target: [metrics.day, metrics.name, metrics.key], set: { count: sql`${metrics.count} + 1` } });
  }
  /** Зберігаємо лише назву джерела зі списку, а не саму адресу */
  source(host = '') { return host ? SOURCES.find(([pattern]) => pattern.test(host.toLowerCase()))?.[1] ?? 'other' : 'direct'; }

  async summary(days: number) {
    const from = toKyiv(new Date(Date.now() - (days - 1) * 86_400_000)).day;
    const [totals, daily, sources] = await Promise.all([
      this.db.select({ name: metrics.name, total: sql<number>`sum(${metrics.count})::int` }).from(metrics).where(gte(metrics.day, from)).groupBy(metrics.name),
      this.db.execute<{ day: string; visits: number; registered: number }>(sql`
        select to_char(d, 'YYYY-MM-DD') as day,
          coalesce(sum(m.count) filter (where m.name = 'visit'), 0)::int as visits, coalesce(sum(m.count) filter (where m.name = 'registered'), 0)::int as registered
        from generate_series(${from}::date, (now() at time zone 'Europe/Kiev')::date, interval '1 day') d left join ${metrics} m on m.day = d::date group by d order by d`),
      this.db.select({ key: metrics.key, total: sql<number>`sum(${metrics.count})::int` }).from(metrics)
        .where(and(gte(metrics.day, from), sql`${metrics.name} = 'visit'`, ne(metrics.key, ''))).groupBy(metrics.key).orderBy(desc(sql`2`)),
    ]);
    const by = new Map(totals.map((row) => [row.name, row.total]));
    return { days, visits: by.get('visit') ?? 0, funnel: FUNNEL.map((name) => ({ name, total: by.get(name) ?? 0 })), daily: daily.rows, sources };
  }
}
