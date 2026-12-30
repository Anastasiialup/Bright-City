import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['uk', 'en'],
  defaultLocale: 'uk',
  localePrefix: 'as-needed',
  // Перший візит завжди українською. Обрану мову запам'ятовує LanguageSwitch, а враховує proxy.ts.
  localeDetection: false,
  localeCookie: false,
  // hreflang стоїть у <head> і в sitemap.xml
  alternateLinks: false,
});
export type Locale = (typeof routing.locales)[number];
