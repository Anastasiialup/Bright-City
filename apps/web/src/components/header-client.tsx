'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { track, watchErrors } from '@/lib/track';

/** На самій головній логотип не є посиланням (вимога ТЗ). */
export function HomeLink({ children }: { children: ReactNode }) {
  return usePathname() === '/' ? <span className="logo">{children}</span> : <Link className="logo" href="/" prefetch={false}>{children}</Link>;
}

/** Поточне місто видно з адреси: /lviv, /lviv/music */
export function CitySwitch({ cities }: { cities: { slug: string; name: string; active: boolean }[] }) {
  const t = useTranslations('nav');
  const first = usePathname().split('/')[1];
  const current = cities.find((city) => city.slug === first);
  const list = (items: typeof cities) => <ul>{items.map((city) => <li key={city.slug}><Link href={`/${city.slug}`} prefetch={false} aria-current={city === current ? 'page' : undefined}>{city.name}</Link></li>)}</ul>;
  const [active, rest] = [cities.filter((city) => city.active), cities.filter((city) => !city.active)];
  return (
    <details className="drop city" name="menu">
      <summary><span className="sr-only">{t('city')}: </span>{current?.name ?? t('allUkraine')}</summary>
      <div className="drop-panel wide">
        <p><Link href="/">{t('allUkraine')}</Link></p>
        {active.length > 0 && list(active)}
        {rest.length > 0 && <><p className="hint">{t('otherCities')}</p>{list(rest)}</>}
      </div>
    </details>
  );
}

export function LanguageSwitch() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('nav');
  return (
    <div className="lang" role="group" aria-label={t('language')}>
      {([['uk', 'Укр', 'Українська'], ['en', 'Eng', 'English']] as const).map(([code, short, name]) => code === locale
        ? <span key={code} aria-current="true" title={name}>{short}</span>
        : (
          <a key={code} href={code === 'en' ? `/en${pathname === '/' ? '' : pathname}` : pathname} hrefLang={code} lang={code} title={name}
            onClick={(event) => {
              document.cookie = `bc_lang=${code}; path=/; max-age=31536000; samesite=lax`;
              if (window.location.search) { event.preventDefault(); window.location.assign(event.currentTarget.href + window.location.search); }
            }}>{short}</a>
        ))}
    </div>
  );
}

export function AccountLink() {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [role, setRole] = useState('');
  useEffect(() => { setRole(document.cookie.match(/(?:^|; )bc_role=(\w+)/)?.[1] ?? ''); }, [pathname]);
  if (role === 'admin') return <Link href="/admin" prefetch={false}>{t('admin')}</Link>;
  if (role === 'organizer') return <Link href="/organizer" prefetch={false}>{t('organizer')}</Link>;
  if (role) return <Link href="/account" prefetch={false}>{t('account')}</Link>;
  return <Link href="/login" prefetch={false} rel="nofollow">{t('login')}</Link>;
}

/** Відвідування рахуємо раз на вкладку й зберігаємо лише загальне число та джерело. */
export function Visit() {
  useEffect(() => {
    let from = '';
    try { from = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* незвична адреса джерела */ }
    if (from !== window.location.hostname) track('visit', { from: from || new URLSearchParams(window.location.search).get('utm_source')?.slice(0, 60) || '' });
    return watchErrors();
  }, []);
  return null;
}

/** Закриває випадні меню після переходу, кліку повз або Escape. */
export function CloseOnNavigate() {
  const pathname = usePathname();
  useEffect(() => {
    const close = () => document.querySelectorAll<HTMLDetailsElement>('.header details[open]').forEach((d) => { d.open = false; });
    close();
    // Щойно відкрили пошук — курсор уже в полі
    const find = document.querySelector<HTMLDetailsElement>('.find');
    const onToggle = () => { if (find?.open) find.querySelector('input')?.focus(); };
    find?.addEventListener('toggle', onToggle);
    const onClick = (e: MouseEvent) => { if (!(e.target as Element).closest('.header details') || (e.target as Element).closest('.drop-panel a')) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { find?.removeEventListener('toggle', onToggle); document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [pathname]);
  return null;
}
