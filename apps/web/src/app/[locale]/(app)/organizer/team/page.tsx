import { getLocale, getTranslations } from 'next-intl/server';
import { Team } from '@/components/organizer-client';
import { Breadcrumbs } from '@/components/ui';
import { redirect } from '@/i18n/navigation';
import { mine, requireMe } from '@/lib/api';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('org', 'team');
export default async function TeamPage() {
  const me = await requireMe('/organizer/team');
  if (!me.organizer) return redirect({ href: '/organizer', locale: await getLocale() });
  const [t, data] = await Promise.all([getTranslations('org'), mine<{ members: { name: string; email: string }[]; invites: { email: string }[] }>('organizer/staff')]);
  return <div className="narrow stack"><Breadcrumbs items={[{ name: t('title'), href: '/organizer' }, { name: t('team') }]} /><h1>{t('team')}</h1><p className="lead">{t('teamText')}</p><Team members={data?.members ?? []} invites={data?.invites ?? []} /></div>;
}
