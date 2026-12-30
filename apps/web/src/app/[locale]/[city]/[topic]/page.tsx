import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Catalog, pagePath, readSearch, type Search } from '@/components/catalog';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { pick } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';

/** Сторінка залежить від параметрів адреси. Дані з API все одно беруться з кешу. */
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: Locale; city: string; topic: string }>; searchParams: Promise<Search> };

/** /lviv/events — усі події міста, /lviv/music — одна тема. */
async function load({ city: citySlug, topic }: { city: string; topic: string }) {
  const city = await api.city(citySlug);
  if (!city) return null;
  if (topic === 'events') return { city, category: undefined, total: city.total };
  const category = (await api.categories(citySlug)).find((c) => c.slug === topic);
  return category ? { city, category, total: category.total } : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, ...slugs } = await params;
  const found = await load(slugs);
  if (!found) return {};
  const t = await getTranslations({ locale, namespace: 'events' });
  const { page, filtered } = readSearch(await searchParams);
  const where = pick(found.city.locative, locale);
  const title = found.category ? t('cityTopicTitle', { topic: pick(found.category.name, locale), where }) : t('cityAll', { where });
  const numbered = (text: string) => (page > 1 ? t('pageTitle', { page, title: text }) : text);
  const description = found.category ? [title, found.category.seo[locale]?.description].filter(Boolean).join('. ') : t('cityAllDescription', { where });
  return buildMetadata({ locale, path: pagePath(`/${slugs.city}/${slugs.topic}`, filtered ? 1 : page), title: numbered(title), description: numbered(description), index: !filtered && found.total > 0 });
}

export default async function CityTopic({ params, searchParams }: Props) {
  const { locale, ...slugs } = await params;
  setRequestLocale(locale);
  const found = await load(slugs);
  if (!found) notFound();
  const { city, category } = found;
  const t = await getTranslations('events');
  const where = pick(city.locative, locale);
  return <Catalog locale={locale} path={`/${slugs.city}/${slugs.topic}`} search={await searchParams} city={city} category={category} heading={category ? t('cityTopic', { topic: pick(category.name, locale), where }) : t('cityAll', { where })} />;
}
