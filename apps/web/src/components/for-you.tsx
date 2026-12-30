'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { send } from '@/lib/send';
import type { EventCard } from '@/lib/types';
import { EventList } from './ui';

/** Головна однакова для всіх і тому миттєва, а особисте дозавантажується лише тим, хто ввійшов. */
export function ForYou({ city }: { city?: string }) {
  const t = useTranslations('home');
  const [items, setItems] = useState<EventCard[]>([]);
  useEffect(() => {
    if (!/(?:^|; )bc_role=/.test(document.cookie)) return;
    send<{ items: EventCard[] }>('GET', 'me/recommended').then((data) => setItems(data.items.filter((event) => !city || !event.city || event.city.slug === city).slice(0, 3))).catch(() => undefined);
  }, [city]);
  if (!items.length) return null;
  return <section className="wrap section"><div className="section-head"><h2>{t('forYou')}</h2><Link href="/account?tab=profile" prefetch={false}>{t('forYouTune')}</Link></div><EventList events={items} /></section>;
}
