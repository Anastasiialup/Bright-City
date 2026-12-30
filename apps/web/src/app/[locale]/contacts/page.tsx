import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Captcha } from '@/components/captcha';
import { MapButton } from '@/components/event-client';
import { socials } from '@/components/footer';
import { ContactForm } from '@/components/public-forms';
import { Breadcrumbs, JsonLd } from '@/components/ui';
import type { Locale } from '@/i18n/routing';
import { api, pageContent } from '@/lib/api';
import { pick } from '@/lib/format';
import { absolute, buildMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ locale: Locale }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const page = await pageContent('contacts', locale);
  return buildMetadata({ locale, path: '/contacts', title: page.title ?? '', description: page.description });
}

export default async function Contacts({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, page, s] = await Promise.all([getTranslations('contact'), pageContent('contacts', locale), api.settings()]);
  const address = pick(s.address, locale);
  const phone = s.phone?.replace(/[^+\d]/g, '');
  return (
    <div className="wrap page narrow">
      <Breadcrumbs items={[{ name: page.h1 ?? '' }]} />
      <h1>{page.h1}</h1>
      <p className="lead">{page.description}</p>
      <dl className="specs">
        {s.phone && <div><dt>{t('phone')}</dt><dd><a href={`tel:${phone}`}>{s.phone}</a></dd></div>}
        {s.email && <div><dt>{t('email')}</dt><dd><a href={`mailto:${s.email}`}>{s.email}</a></dd></div>}
        {address && <div><dt>{t('address')}</dt><dd>{address}</dd></div>}
        {pick(s.hours, locale) && <div><dt>{t('hours')}</dt><dd>{pick(s.hours, locale)}</dd></div>}
      </dl>
      {s.address?.uk && <MapButton query={s.address.uk} title={address} />}
      <ul className="contacts-line">{socials(s).map(([name, url]) => <li key={name}><a href={url} target="_blank" rel="noopener">{name}</a></li>)}</ul>
      <section className="section"><h2>{t('form')}</h2><ContactForm captcha={<Captcha />} /></section>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': address ? 'LocalBusiness' : 'Organization', name: SITE_NAME, url: absolute(locale, '/'), logo: `${SITE_URL}/apple-icon.png`, image: absolute(locale, '/og'),
        email: s.email || undefined, telephone: phone || undefined, sameAs: socials(s).length ? socials(s).map(([, url]) => url) : undefined,
        ...(address && { openingHours: s.openingHours || undefined, address: { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'UA' } }),
      }} />
    </div>
  );
}
