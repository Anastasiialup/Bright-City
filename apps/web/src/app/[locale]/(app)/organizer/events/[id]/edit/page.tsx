import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { EventForm } from '@/components/event-form';
import { Breadcrumbs } from '@/components/ui';
import { api, mine, requireMe } from '@/lib/api';
import { pick } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { EventDraft, L10n } from '@/lib/types';

export const generateMetadata = () => privateMetadata('form', 'editTitle');
export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe(`/organizer/events/${id}/edit`);
  const [locale, t, to, categories, cities, others, event] = await Promise.all([
    getLocale(), getTranslations('form'), getTranslations('org'), api.categories(), api.cities(), mine<{ id: string; title: L10n }[]>('organizer/picker'), mine<EventDraft>(`organizer/events/${encodeURIComponent(id)}`),
  ]);
  if (!event) notFound();
  return <><Breadcrumbs items={[{ name: to('title'), href: '/organizer' }, { name: pick(event.title, locale) }]} /><h1>{t('editTitle')}</h1><EventForm event={event} categories={categories} cities={cities} others={(others ?? []).filter((o) => o.id !== id)} admin={me.role === 'admin'} /></>;
}
