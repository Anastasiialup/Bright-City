import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArticleList } from '@/components/article-list';
import { Captcha } from '@/components/captcha';
import { pagePath, type Search } from '@/components/catalog';
import { SubscribeForm } from '@/components/public-forms';
import { Breadcrumbs, Pagination } from '@/components/ui';
import type { Locale } from '@/i18n/routing';
import { api, pageContent } from '@/lib/api';
import { buildMetadata } from '@/lib/seo';

/** Сторінка залежить від параметрів адреси. Дані з API все одно беруться з кешу. */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> };
const pageOf = (search: Search) => { const n = Number(search.page ?? 1); return Number.isInteger(n) && n > 0 ? n : 1; };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const page = pageOf(await searchParams);
  const content = await pageContent('blog', locale);
  const t = await getTranslations({ locale, namespace: 'events' });
  const numbered = (text = '') => (page > 1 ? t('pageTitle', { page, title: text }) : text);
  return buildMetadata({ locale, path: pagePath('/blog', page), title: numbered(content.title), description: numbered(content.description) });
}

export default async function Blog({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = pageOf(await searchParams);
  const [t, content, list] = await Promise.all([getTranslations('blog'), pageContent('blog', locale), api.articles(page)]);
  if (page > list.pages) notFound();
  return (
    <div className="wrap page">
      <Breadcrumbs items={[{ name: content.h1 ?? '' }]} />
      <h1>{content.h1}</h1>
      {list.items.length ? <ArticleList articles={list.items} level={2} /> : <p>{t('empty')}</p>}
      <Pagination page={page} pages={list.pages} href={(n) => pagePath('/blog', n)} />
      <SubscribeForm captcha={<Captcha />} />
    </div>
  );
}
