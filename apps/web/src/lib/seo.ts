import type { Metadata } from 'next';
import type { Locale } from '@/i18n/routing';
import { INDEXABLE, SITE_NAME, SITE_URL } from './site';

export const absolute = (locale: Locale, path: string) => `${SITE_URL}${locale === 'en' ? '/en' : ''}${path === '/' ? (locale === 'en' ? '' : '/') : path}`;

type Input = {
  locale: Locale; path: string; title: string; description?: string; index?: boolean;
  /** false: сторінка не перекладена, англійська версія закрита від індексації й відсутня в hreflang */
  translated?: boolean; image?: string; type?: 'website' | 'article';
};

export function buildMetadata({ locale, path, title, description, index = true, translated = true, image, type = 'website' }: Input): Metadata {
  const url = absolute(locale, path);
  const full = title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`;
  const visible = INDEXABLE && index && (translated || locale === 'uk');
  return {
    title: { absolute: full },
    description,
    robots: visible ? { index: true, follow: true, 'max-image-preview': 'large' } : { index: false, follow: true },
    alternates: {
      canonical: url,
      ...(index && { languages: translated
        ? { uk: absolute('uk', path), en: absolute('en', path), 'x-default': absolute('uk', path) }
        : { uk: absolute('uk', path), 'x-default': absolute('uk', path) } }),
    },
    openGraph: { type, url, title, description, siteName: SITE_NAME, locale: locale === 'uk' ? 'uk_UA' : 'en_GB', images: [image ?? absolute(locale, '/og')] },
    twitter: { card: 'summary_large_image' },
  };
}

export const breadcrumbLd = (items: { name: string; url: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@id': item.url, name: item.name } })),
});
export const listLd = (items: { url: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, url: item.url })),
});
