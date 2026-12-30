import { getTranslations } from 'next-intl/server';
import { OrganizerForm } from '@/components/organizer-client';
import { Breadcrumbs } from '@/components/ui';
import { requireMe } from '@/lib/api';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('org', 'profile');
export default async function OrganizerProfile() {
  const me = await requireMe('/organizer/profile');
  const t = await getTranslations('org');
  return <div className="narrow stack"><Breadcrumbs items={[{ name: t('title'), href: '/organizer' }, { name: t('profile') }]} /><h1>{t('profile')}</h1><OrganizerForm organizer={me.organizer} email={me.email} /></div>;
}
