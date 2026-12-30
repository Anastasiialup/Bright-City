import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { HomePage } from '@/components/home-page';
import type { Locale } from '@/i18n/routing';
import { pageContent } from '@/lib/api';
import { buildMetadata } from '@/lib/seo';
import { SITE_NAME } from '@/lib/site';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const page = await pageContent('home', locale);
  return buildMetadata({ locale, path: '/', title: page.title ?? SITE_NAME, description: page.description });
}

export default async function Home({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <HomePage locale={locale} />;
}
