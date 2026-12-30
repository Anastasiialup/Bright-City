import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { pick } from '@/lib/format';
import { SITE_NAME } from '@/lib/site';
import type { Settings } from '@/lib/types';
import { Mark } from './header';

export const socials = (s: Settings) => ([['Facebook', s.facebook], ['Instagram', s.instagram], ['YouTube', s.youtube], ['Telegram', s.telegram]] as const).filter(([, url]) => url) as [string, string][];

export function Footer({ settings, year }: { settings: Settings; year: number }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <footer className="footer">
      <div className="wrap footer-in">
        <div>
          <span className="logo"><Mark />{SITE_NAME}</span>
          <p>{t('footer.about')}</p>
          <p>© {year} {SITE_NAME}</p>
        </div>
        <nav aria-label={t('footer.sections')}>
          <Link prefetch={false} href="/events">{t('nav.events')}</Link>
          <Link prefetch={false} href="/blog">{t('nav.blog')}</Link>
          <Link prefetch={false} href="/about">{t('nav.about')}</Link>
          <Link prefetch={false} href="/contacts">{t('nav.contacts')}</Link>
        </nav>
        <nav aria-label={t('footer.documents')}>
          <Link prefetch={false} href="/payment">{t('nav.payment')}</Link>
          <Link prefetch={false} href="/terms">{t('nav.terms')}</Link>
          <Link prefetch={false} href="/privacy">{t('nav.privacy')}</Link>
        </nav>
        <div className="footer-contact">
          {settings.phone && <a href={`tel:${settings.phone.replace(/[^+\d]/g, '')}`}>{settings.phone}</a>}
          {settings.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}
          {settings.hours && <span>{pick(settings.hours, locale)}</span>}
          {socials(settings).map(([name, url]) => <a key={name} href={url} rel="noopener" target="_blank">{name}</a>)}
        </div>
      </div>
    </footer>
  );
}
