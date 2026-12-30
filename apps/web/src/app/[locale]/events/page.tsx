import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Catalog, pagePath, readSearch, type Search } from '@/components/catalog';
import type { Locale } from '@/i18n/routing';
import { pageContent } from '@/lib/api';
import { buildMetadata } from '@/lib/seo';

/** Сторінка залежить від параметрів адреси. Дані з API все одно беруться з кешу. */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { page, filtered } = readSearch(await searchParams);
  const content = await pageContent('events', locale);
  const t = await getTranslations({ locale, namespace: 'events' });
  const numbered = (text = '') => (page > 1 ? t('pageTitle', { page, title: text }) : text);
  return buildMetadata({ locale, path: pagePath('/events', filtered ? 1 : page), title: numbered(content.title), description: numbered(content.description), index: !filtered });
}

export default async function Events({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const content = await pageContent('events', locale);
  return <Catalog locale={locale} path="/events" search={await searchParams} heading={content.h1 ?? ''} body={content.body} />;
}
