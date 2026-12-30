import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { pick } from '@/lib/format';
import { SITE_NAME } from '@/lib/site';
import type { Category, City } from '@/lib/types';
import { AccountLink, CitySwitch, CloseOnNavigate, HomeLink, LanguageSwitch, Visit } from './header-client';

/** Тимчасовий знак, поки немає логотипа. */
export const Mark = () => (
  <svg className="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 24V8L12 1l10 7v16z" fill="currentColor" /><path d="M8 11h8v8H8z" fill="#ffc93c" /></svg>
);

export function Header({ categories, cities }: { categories: Category[]; cities: City[] }) {
  const t = useTranslations('nav');
  const te = useTranslations('events');
  const locale = useLocale();
  const roots = categories.filter((category) => !category.parentId);
  const links = (
    <>
      <Link href="/events">{t('allEvents')}</Link>
      <Link href="/blog">{t('blog')}</Link>
      <Link href="/about">{t('about')}</Link>
    </>
  );
  const catalog = (
    <ul className="catalog">
      {roots.map((root) => (
        <li key={root.id}>
          <Link href={`/events/${root.slug}`}>{pick(root.name, locale)}</Link>
          {categories.some((c) => c.parentId === root.id) && (
            <ul>{categories.filter((c) => c.parentId === root.id).map((c) => <li key={c.id}><Link href={`/events/${c.slug}`}>{pick(c.name, locale)}</Link></li>)}</ul>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <header className="header">
      <a className="skip" href="#main">{t('skip')}</a>
      <div className="wrap header-in">
        <HomeLink><Mark />{SITE_NAME}</HomeLink>
        <CitySwitch cities={cities.map((c) => ({ slug: c.slug, name: pick(c.name, locale), active: c.total > 0 }))} />
        <nav className="header-nav" aria-label={t('main')}>
          <details className="drop" name="menu"><summary>{t('catalog')}</summary><div className="drop-panel wide">{catalog}</div></details>
          {links}
        </nav>
        <div className="header-tools">
          <details className="drop find" name="menu">
            <summary aria-label={t('search')}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="m15.5 15.5 6 6" stroke="currentColor" strokeWidth="2.5" /></svg></summary>
            <div className="drop-panel"><form action={locale === 'en' ? '/en/events' : '/events'} role="search" className="find-form"><input type="search" name="q" aria-label={t('search')} placeholder={te('queryPlaceholder')} maxLength={100} required /><button className="button">{t('search')}</button></form></div>
          </details>
          <LanguageSwitch />
          <AccountLink />
          <Link className="button button-line header-create" href="/organizer/events/new" prefetch={false} rel="nofollow">{t('create')}</Link>
          <details className="drop burger" name="menu">
            <summary aria-label={t('menu')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2.5" /></svg></summary>
            <div className="drop-panel"><nav aria-label={t('menu')} className="burger-links">{links}<Link href="/organizer/events/new" prefetch={false} rel="nofollow">{t('create')}</Link></nav>{catalog}</div>
          </details>
        </div>
      </div>
      <CloseOnNavigate />
      <Visit />
    </header>
  );
}
