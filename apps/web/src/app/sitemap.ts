import type { MetadataRoute } from 'next';
import { api } from '@/lib/api';
import { absolute } from '@/lib/seo';

export const dynamic = 'force-dynamic';

function entry(path: string, translated = true, lastModified?: string): MetadataRoute.Sitemap {
  const languages = translated ? { uk: absolute('uk', path), en: absolute('en', path), 'x-default': absolute('uk', path) } : { uk: absolute('uk', path), 'x-default': absolute('uk', path) };
  return (translated ? ['uk', 'en'] as const : ['uk'] as const).map((locale) => ({ url: absolute(locale, path), lastModified, alternates: { languages } }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ events, organizers, pairs, cityTopics }, categories, articles, cities] = await Promise.all([api.sitemap(), api.categories(), api.articlesSitemap(), api.cities()]);
  return [
    ...['/', '/events', '/blog', '/about', '/contacts', '/payment', '/terms', '/privacy'].flatMap((path) => entry(path)),
    // Порожні категорії мають noindex, тому сюди не потрапляють
    ...categories.filter((c) => c.total > 0).flatMap((c) => entry(`/events/${c.slug}`)),
    ...cities.filter((c) => c.total > 0).flatMap((c) => [...entry(`/${c.slug}`), ...entry(`/${c.slug}/events`)]),
    ...cityTopics.flatMap((path) => entry(`/${path}`)),
    ...pairs.flatMap((p) => entry(`/events/${p.organizer}-${p.category}`)),
    ...organizers.flatMap((o) => entry(`/organizers/${o.slug}`)),
    ...events.flatMap((e) => entry(`/events/${e.slug}`, e.en, e.updatedAt)),
    ...articles.flatMap((a) => entry(`/blog/${a.slug}`, a.en, a.updatedAt)),
  ];
}
