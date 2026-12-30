import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArticleList } from '@/components/article-list';
import { Captcha } from '@/components/captcha';
import { Share } from '@/components/event-client';
import { Poster } from '@/components/poster';
import { CommentForm, SubscribeForm } from '@/components/public-forms';
import { RichText } from '@/components/rich-text';
import { Breadcrumbs, EventList, JsonLd } from '@/components/ui';
import { Link, permanentRedirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { fullDate, imageSet, pick, translated } from '@/lib/format';
import { absolute, breadcrumbLd, buildMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ locale: Locale; slug: string }> };
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const a = await api.article(slug);
  if (!a || 'redirect' in a) return {};
  return buildMetadata({
    locale, path: `/blog/${slug}`, type: 'article', title: a.seo[locale]?.title || pick(a.title, locale), description: a.seo[locale]?.description || pick(a.excerpt, locale),
    translated: Boolean(a.title.en && a.body.en), image: a.image ? SITE_URL + imageSet(a.image).src : undefined,
  });
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const a = await api.article(slug);
  if (!a) notFound();
  if ('redirect' in a) return permanentRedirect({ href: `/blog/${a.redirect}`, locale });
  const [t, tn, te, events] = await Promise.all([getTranslations('blog'), getTranslations('nav'), getTranslations('event'), api.events({ category: a.category?.slug, limit: 3 })]);
  const title = pick(a.title, locale);
  const url = absolute(locale, `/blog/${slug}`);
  return (
    <div className="wrap page">
      <article className="narrow">
        <Breadcrumbs items={[{ name: tn('blog'), href: '/blog' }, { name: title }]} />
        <h1>{a.seo[locale]?.h1 || title}</h1>
        {!translated(locale, a.title, a.body) && <p className="notice">{te('translationMissing')}</p>}
        <p className="byline">{a.author && <span>{a.author}</span>} <time dateTime={a.publishedAt}>{fullDate(a.publishedAt, locale)}</time></p>
        <Poster slug={a.slug} category={a.category?.slug ?? 'city'} image={a.image} alt={a.imageAlt.uk ? a.imageAlt : a.title} locale={locale} sizes="(max-width: 760px) 100vw, 720px" priority className="event-poster" />
        <RichText text={pick(a.body, locale)} />
        <Share url={url} title={title} />
      </article>
      <section className="section">
        <div className="section-head"><h2>{t('toEvents')}</h2><Link href={a.category ? `/events/${a.category.slug}` : '/events'}>{t('ctaButton')}</Link></div>
        <p>{t('toEventsText')}</p>
        <EventList events={events.items} />
      </section>
      {a.related.length > 0 && <section className="section"><h2>{t('related')}</h2><ArticleList articles={a.related} /></section>}
      <section className="section narrow">
        <h2>{t('comments')}</h2>
        {a.comments.length ? <ul className="comments">{a.comments.map((c) => <li key={c.id}><strong>{c.name}</strong> <time dateTime={c.createdAt}>{fullDate(c.createdAt, locale)}</time><p>{c.body}</p></li>)}</ul> : <p>{t('noComments')}</p>}
        <h3>{t('leave')}</h3>
        <CommentForm slug={slug} captcha={<Captcha />} />
      </section>
      <SubscribeForm captcha={<Captcha />} />
      <JsonLd data={breadcrumbLd([{ name: tn('home'), url: absolute(locale, '/') }, { name: tn('blog'), url: absolute(locale, '/blog') }, { name: title, url }])} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'BlogPosting', mainEntityOfPage: { '@type': 'WebPage', '@id': url }, headline: title, description: pick(a.excerpt, locale), inLanguage: locale,
        image: [a.image ? SITE_URL + imageSet(a.image).src : absolute(locale, '/og')], datePublished: a.publishedAt, dateModified: a.updatedAt,
        author: a.author ? { '@type': 'Person', name: a.author } : { '@type': 'Organization', name: SITE_NAME },
        publisher: { '@type': 'Organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: `${SITE_URL}/apple-icon.png`, width: 180, height: 180 } },
      }} />
    </div>
  );
}
