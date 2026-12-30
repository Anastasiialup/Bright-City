import { getLocale, getTranslations } from 'next-intl/server';
import { EventForm } from '@/components/event-form';
import { Breadcrumbs } from '@/components/ui';
import { redirect } from '@/i18n/navigation';
import { api, mine, requireMe } from '@/lib/api';
import { privateMetadata } from '@/lib/private-page';
import type { L10n } from '@/lib/types';

export const generateMetadata = () => privateMetadata('form', 'newTitle');
export default async function NewEvent() {
  const me = await requireMe('/organizer/events/new');
  if (!me.organizer) return redirect({ href: '/organizer', locale: await getLocale() });
  const [t, to, categories, cities, others] = await Promise.all([getTranslations('form'), getTranslations('org'), api.categories(), api.cities(), mine<{ id: string; title: L10n }[]>('organizer/picker')]);
  return <><Breadcrumbs items={[{ name: to('title'), href: '/organizer' }, { name: t('newTitle') }]} /><h1>{t('newTitle')}</h1><EventForm categories={categories} cities={cities} others={others ?? []} admin={me.role === 'admin'} /></>;
}
