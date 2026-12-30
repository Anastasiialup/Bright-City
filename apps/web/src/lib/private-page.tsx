import type { Metadata } from 'next';
import { getMessages, getTranslations } from 'next-intl/server';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { SITE_NAME } from './site';
import type messagesShape from '@/messages/uk.json';

type Section = keyof typeof messagesShape;

/** Метадані сторінок, яких не має бути в пошуку. */
export async function privateMetadata(section: 'auth' | 'account' | 'org' | 'checkin' | 'admin' | 'form' | 'invite' | 'unsubscribe', key: string): Promise<Metadata> {
  const t = await getTranslations(section);
  return { title: { absolute: `${t(key as never)} — ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** Додає в браузер тексти кабінетів: публічним сторінкам вони не потрібні. */
export async function MoreMessages({ sections, children }: { sections: Section[]; children: ReactNode }) {
  const all = await getMessages();
  const shared: Section[] = ['nav', 'errors', 'event', 'events'];
  return <NextIntlClientProvider messages={Object.fromEntries([...shared, ...sections].map((key) => [key, all[key]])) as typeof all}>{children}</NextIntlClientProvider>;
}
export const safeNext = (next: unknown) => (typeof next === 'string' && /^\/(?![/\\])[\w\-/?=&%.]*$/.test(next) ? next.replace(/^\/en(?=\/|$)/, '') || '/account' : '/account');
