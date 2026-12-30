import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FollowButton } from '@/components/follow';
import { RichText } from '@/components/rich-text';
import { Breadcrumbs, EventList, JsonLd } from '@/components/ui';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { pick } from '@/lib/format';
import { absolute, breadcrumbLd, buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale; slug: string }> };
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const organizer = await api.organizer(slug);
  if (!organizer) return {};
  const t = await getTranslations({ locale, namespace: 'organizerPage' });
  return buildMetadata({ locale, path: `/organizers/${slug}`, title: t('title', { name: organizer.name }), description: pick(organizer.description, locale).slice(0, 160) || t('description', { name: organizer.name }), index: organizer.total > 0 });
}

export default async function OrganizerPublic({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const organizer = await api.organizer(slug);
  if (!organizer) notFound();
  const [t, tn, events] = await Promise.all([getTranslations('organizerPage'), getTranslations('nav'), api.events({ organizer: slug, limit: 30 })]);
  return (
    <div className="wrap page">
      <Breadcrumbs items={[{ name: tn('events'), href: '/events' }, { name: organizer.name }]} />
      <h1>{organizer.name}</h1>
      <div className="lead"><RichText text={pick(organizer.description, locale)} /></div>
      <ul className="contacts-line">
        {organizer.contactEmail && <li><a href={`mailto:${organizer.contactEmail}`}>{organizer.contactEmail}</a></li>}
        {organizer.contactPhone && <li><a href={`tel:${organizer.contactPhone.replace(/[^+\d]/g, '')}`}>{organizer.contactPhone}</a></li>}
        {organizer.website && <li><a href={organizer.website} rel="nofollow ugc noopener" target="_blank">{t('website')}</a></li>}
      </ul>
      <FollowButton kind="organizer" slug={slug} />
      <section className="section"><h2>{t('upcoming')}</h2>{events.items.length ? <EventList events={events.items} /> : <p>{t('none')}</p>}</section>
      <JsonLd data={breadcrumbLd([{ name: tn('home'), url: absolute(locale, '/') }, { name: tn('events'), url: absolute(locale, '/events') }, { name: organizer.name, url: absolute(locale, `/organizers/${slug}`) }])} />
    </div>
  );
}
