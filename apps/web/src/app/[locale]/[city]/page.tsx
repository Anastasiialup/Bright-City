import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomePage } from '@/components/home-page';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { pick } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale; city: string }> };
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, city: slug } = await params;
  const city = await api.city(slug);
  if (!city) return {};
  const t = await getTranslations({ locale, namespace: 'home' });
  const where = pick(city.locative, locale);
  const seo = city.seo[locale];
  // Місто без подій не індексуємо, доки там щось не з'явиться
  return buildMetadata({ locale, path: `/${slug}`, title: seo?.title || t('cityTitle', { where }), description: seo?.description || t('cityDescription', { where }), index: city.total > 0 });
}

export default async function CityHome({ params }: Props) {
  const { locale, city: slug } = await params;
  setRequestLocale(locale);
  const city = await api.city(slug);
  if (!city) notFound();
  return <HomePage locale={locale} city={city} />;
}
