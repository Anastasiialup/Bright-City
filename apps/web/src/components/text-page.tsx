import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { pageContent } from '@/lib/api';
import { buildMetadata } from '@/lib/seo';
import { RichText } from './rich-text';
import { Breadcrumbs } from './ui';

type Props = { params: Promise<{ locale: Locale }> };

/** Сторінка з тексту, який редагується в адмін-панелі. */
export function textPage(key: string) {
  return {
    async generateMetadata({ params }: Props): Promise<Metadata> {
      const { locale } = await params;
      const page = await pageContent(key, locale);
      return buildMetadata({ locale, path: `/${key}`, title: page.title ?? '', description: page.description });
    },
    async Page({ params }: Props) {
      const { locale } = await params;
      setRequestLocale(locale);
      const page = await pageContent(key, locale);
      return <div className="wrap page narrow"><Breadcrumbs items={[{ name: page.h1 ?? '' }]} /><h1>{page.h1}</h1><RichText text={page.body ?? ''} /></div>;
    },
  };
}
