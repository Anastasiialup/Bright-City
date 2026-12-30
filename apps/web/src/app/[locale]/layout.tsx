import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
import { routing } from '@/i18n/routing';
import { api } from '@/lib/api';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import '../globals.css';

// Next.js вимагає тут літерали, тому діапазони символів повторюються.
const textCyrillic = localFont({ src: '../../fonts/sofia-sans-cyrillic-wght-normal.woff2', weight: '1 1000', variable: '--text-cyr', declarations: [{ prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' }], adjustFontFallback: false });
const textLatin = localFont({ src: '../../fonts/sofia-sans-latin-wght-normal.woff2', weight: '1 1000', variable: '--text-lat', declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }] });
const displayCyrillic = localFont({ src: '../../fonts/sofia-sans-extra-condensed-cyrillic-wght-normal.woff2', weight: '1 1000', variable: '--display-cyr', declarations: [{ prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' }], adjustFontFallback: false });
const displayLatin = localFont({ src: '../../fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2', weight: '1 1000', variable: '--display-lat', declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }], fallback: ['Arial Narrow', 'sans-serif'] });

export const metadata: Metadata = { metadataBase: new URL(SITE_URL), applicationName: SITE_NAME };
export const viewport: Viewport = { themeColor: '#b9cbe6', colorScheme: 'light' };

/** Порожній список: сторінки створюються під час першого запиту, тож збірка не потребує запущеного API. */
export const generateStaticParams = () => [];

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [categories, settings, messages, cities] = await Promise.all([api.categories(), api.settings(), getMessages(), api.cities()]);
  // У браузер їдуть лише тексти публічних інтерактивних блоків. Кабінети додають свої.
  const { nav, event, events, errors, blog, contact, home } = messages;
  return (
    <html lang={locale} className={`${textCyrillic.variable} ${textLatin.variable} ${displayCyrillic.variable} ${displayLatin.variable}`}>
      <body>
        <NextIntlClientProvider messages={{ nav, event, events, errors, blog, contact, home: { forYou: home.forYou, forYouTune: home.forYouTune } } as unknown as typeof messages}>
          <Header categories={categories} cities={cities} />
          <main id="main">{children}</main>
          <Footer settings={settings} year={new Date().getFullYear()} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
