import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Catalog, pagePath, readSearch, type Search } from '@/components/catalog';
import { EventPage } from '@/components/event-page';
import { permanentRedirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { imageSet, pick, translated } from '@/lib/format';
import { absolute, buildMetadata } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

/** Сторінка залежить від параметрів адреси. Дані з API все одно беруться з кешу. */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: Locale; slug: string }>; searchParams: Promise<Search> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const found = await api.resolve(slug);
  if (!found || found.type === 'redirect') return {};
  const path = `/events/${slug}`;
  if (found.type === 'event') {
    const { event } = found;
    const seo = event.seo[locale];
    return buildMetadata({
      locale, path, title: seo?.title || pick(event.title, locale), description: seo?.description || pick(event.summary, locale),
      translated: Boolean(event.title.en && event.description.en),
      image: event.image ? SITE_URL + imageSet(event.image).src : absolute(locale, `${path}/og`),
    });
  }
  const t = await getTranslations({ locale, namespace: 'events' });
  const { page, filtered } = readSearch(await searchParams);
  const name = pick(found.category.name, locale);
  const seo = found.category.seo[locale];
  const base = found.type === 'category'
    ? { title: seo?.title || t('categoryTitle', { name }), description: seo?.description || t('categoryTitle', { name }) }
    : { title: t('byOrganizer', { category: name, organizer: found.organizer.name }), description: t('byOrganizer', { category: seo?.description || name, organizer: found.organizer.name }) };
  const numbered = (text: string) => (page > 1 ? t('pageTitle', { page, title: text }) : text);
  const { total } = await api.events({ category: found.category.slug, ...(found.type === 'organizer-category' && { organizer: found.organizer.slug }), limit: 1 });
  return buildMetadata({ locale, path: pagePath(path, filtered ? 1 : page), title: numbered(base.title), description: numbered(base.description), index: !filtered && total > 0 });
}

export default async function EventOrCategory({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const found = await api.resolve(slug);
  if (!found) notFound();
  if (found.type === 'redirect') return permanentRedirect({ href: `/events/${found.slug}`, locale });
  if (found.type === 'event') return <EventPage event={found.event} locale={locale} missing={!translated(locale, found.event.title, found.event.description)} />;
  const t = await getTranslations('events');
  const name = pick(found.category.name, locale);
  const seo = found.category.seo[locale];
  return found.type === 'category'
    ? <Catalog locale={locale} path={`/events/${slug}`} search={await searchParams} category={found.category} heading={seo?.h1 || name} body={seo?.body} />
    : <Catalog locale={locale} path={`/events/${slug}`} search={await searchParams} category={found.category} organizer={found.organizer} heading={t('byOrganizer', { category: name, organizer: found.organizer.name })} intro={pick(found.organizer.description, locale)} />;
}
