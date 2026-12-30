import 'server-only';
import { cookies } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import type { Article, ArticleCard, Category, City, EventCard, EventFull, Me, Organizer, Paged, SeoFields, Settings, Seo } from './types';
import type { Locale } from '@/i18n/routing';

const API = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
/** Збільшуйте, коли змінюється форма відповідей API: інакше після оновлення сайт кілька хвилин читатиме старий кеш. */
const SHAPE = '3';
type Tag = 'events' | 'categories' | 'articles' | 'pages' | 'settings';

/** Публічні дані: кешуються на 5 хвилин і скидаються одразу, коли API повідомляє про зміну. */
async function get<T>(path: string, tag: Tag): Promise<T | null> {
  const res = await fetch(`${API}/api/${path}`, { headers: { 'x-shape': SHAPE }, next: { revalidate: 300, tags: [tag] } });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json() as Promise<T>;
}

export type Resolved =
  | { type: 'category'; category: Category }
  | { type: 'event'; event: EventFull }
  | { type: 'redirect'; slug: string }
  | { type: 'organizer-category'; category: Category; organizer: { slug: string; name: string; description: { uk: string; en: string } } };

const emptyPage = { items: [], total: 0, page: 1, pages: 1 };
export const api = {
  events: async (params: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]).sort());
    return (await get<Paged<EventCard>>(`catalog/events?${query}`, 'events')) ?? (emptyPage as Paged<EventCard>);
  },
  resolve: (slug: string) => get<Resolved>(`catalog/resolve/${encodeURIComponent(slug)}`, 'events'),
  cities: async () => (await get<City[]>('catalog/cities', 'events')) ?? [],
  city: async (slug: string) => (await api.cities()).find((city) => city.slug === slug),
  days: async (from: string, to: string, city?: string) => (await get<Record<string, number>>(`catalog/days?from=${from}&to=${to}${city ? `&city=${city}` : ''}`, 'events')) ?? {},
  categories: async (city?: string) => (await get<Category[]>(`catalog/categories${city ? `?city=${city}` : ''}`, 'events')) ?? [],
  facets: async (city?: string) => (await get<{ organizers: { slug: string; name: string }[] }>(`catalog/facets${city ? `?city=${city}` : ''}`, 'events')) ?? { organizers: [] },
  organizer: (slug: string) => get<Organizer & { total: number }>(`catalog/organizers/${encodeURIComponent(slug)}`, 'events'),
  organizers: async () => (await get<{ slug: string; name: string; upcoming: number }[]>('catalog/organizers', 'events')) ?? [],
  sitemap: async () => (await get<{ events: { slug: string; updatedAt: string; en: boolean }[]; organizers: { slug: string }[]; pairs: { organizer: string; category: string }[]; cityTopics: string[] }>('catalog/sitemap', 'events'))!,
  articles: async (page: number) => (await get<Paged<ArticleCard>>(`content/articles?page=${page}`, 'articles')) ?? (emptyPage as Paged<ArticleCard>),
  article: (slug: string) => get<Article | { redirect: string }>(`content/articles/${encodeURIComponent(slug)}`, 'articles'),
  articlesSitemap: async () => (await get<{ slug: string; updatedAt: string; en: boolean }[]>('content/articles-sitemap', 'articles')) ?? [],
  pages: async () => (await get<Record<string, Seo>>('content/pages', 'pages')) ?? {},
  settings: async () => (await get<Settings>('content/settings', 'settings')) ?? {},
  providers: async () => {
    const res = await fetch(`${API}/api/auth/providers`, { next: { revalidate: 300 } });
    return res.ok ? (res.json() as Promise<('google' | 'facebook')[]>) : [];
  },
};

export async function pageContent(key: string, locale: Locale): Promise<SeoFields> {
  const seo = (await api.pages())[key];
  return { ...seo?.uk, ...Object.fromEntries(Object.entries(seo?.[locale] ?? {}).filter(([, value]) => value)) };
}

/** Запит від імені користувача. Не кешується. null = немає або немає доступу. */
export async function mine<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API}/api/${path}`, { cache: 'no-store', headers: { cookie: (await cookies()).toString() } });
  if ([400, 401, 403, 404].includes(res.status)) return null;
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json() as Promise<T>;
}

export async function requireMe(next: string): Promise<Me> {
  const me = await mine<Me>('auth/me');
  if (me) return me;
  return redirect({ href: { pathname: '/login', query: { next } }, locale: await getLocale() });
}
