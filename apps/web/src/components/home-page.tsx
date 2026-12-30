import { getTranslations } from 'next-intl/server';
import { theme } from '@/components/poster';
import { FollowButton } from '@/components/follow';
import { ForYou } from '@/components/for-you';
import { RichText } from '@/components/rich-text';
import { Skyline } from '@/components/skyline';
import { Empty, EventList, JsonLd, PosterTile } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { api, pageContent } from '@/lib/api';
import { addDays, kyivDay, pick } from '@/lib/format';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import type { City } from '@/lib/types';

/** Афіша всієї країни або одного міста. */
export async function HomePage({ locale, city }: { locale: Locale; city?: City }) {
  const base = city ? `/${city.slug}/events` : '/events';
  const today = kyivDay();
  const [t, tn, page, counts, soon, featured, online, workshops, categories, organizers, cities] = await Promise.all([
    getTranslations('home'), getTranslations('nav'), pageContent('home', locale), api.days(today, addDays(today, 6), city?.slug),
    api.events({ limit: 6, city: city?.slug }), api.events({ featured: 1, limit: 5, city: city?.slug }), api.events({ format: 'online', limit: 3 }),
    api.events({ category: 'workshops', limit: 3, city: city?.slug }), api.categories(city?.slug), city ? [] : api.organizers(), api.cities(),
  ]);
  const where = pick(city?.locative, locale);
  const topics = categories.filter((c) => !c.parentId && (!city || c.total > 0));
  const active = cities.filter((c) => c.total > 0);
  const saturday = Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 6)!;
  const weekend = new Date(`${today}T12:00:00Z`).getUTCDay() === 0 ? { from: today, to: today } : { from: saturday, to: addDays(saturday, 1) };
  const quick: [string, Record<string, string>][] = [
    [t('today'), { from: today, to: today }], [t('tomorrow'), { from: addDays(today, 1), to: addDays(today, 1) }], [t('weekend'), weekend],
    [t('free'), { price: 'free' }], ...(city ? [] : [[t('online'), { format: 'online' }] as [string, Record<string, string>]]), [t('students'), { q: 'студентам' }],
  ];
  const shelf = (title: string, items: typeof soon.items, href: Parameters<typeof Link>[0]['href']) => items.length > 0 && (
    <section className="wrap section" key={title}>
      <div className="section-head"><h2>{title}</h2><Link href={href} rel="nofollow">{t('all')}</Link></div>
      <EventList events={items} />
    </section>
  );

  return (
    <>
      <section className="hero">
        <div className="wrap hero-in">
          <h1>{city ? city.seo[locale]?.h1 || t('cityH1', { where }) : page.h1}</h1>
          <form className="hero-search" action={`${locale === 'en' ? '/en' : ''}${base}`} role="search">
            <label htmlFor="q">{t('searchLabel')}</label>
            {!city && active.length > 1 && (
              <select name="city" aria-label={tn('city')} defaultValue=""><option value="">{tn('allUkraine')}</option>{active.map((c) => <option key={c.slug} value={c.slug}>{pick(c.name, locale)}</option>)}</select>
            )}
            <div><input id="q" name="q" type="search" placeholder={t('searchPlaceholder')} maxLength={100} /><button className="button">{t('search')}</button></div>
          </form>
          {city && <FollowButton kind="city" slug={city.slug} />}
          <ul className="quick">{quick.map(([label, query]) => <li key={label}><Link href={{ pathname: base, query }} rel="nofollow" prefetch={false}>{label}</Link></li>)}</ul>
        </div>
        <div className="wrap">{Object.keys(counts).length > 0 && <p className="hero-hint">{t('skylineHint')}</p>}<Skyline today={today} counts={counts} base={base} /></div>
      </section>

      <ForYou city={city?.slug} />
      {city && soon.items.length === 0 && (
        <section className="wrap section"><Empty title={t('cityEmpty', { where })}><p>{t('cityEmptyText')}</p><p className="actions"><Link className="button" href="/organizer/events/new" prefetch={false} rel="nofollow">{tn('create')}</Link><Link href={{ pathname: '/events', query: { format: 'online' } }} rel="nofollow">{t('seeOnline')}</Link></p></Empty></section>
      )}
      {shelf(t('soon'), soon.items, base)}

      {!city && active.length > 0 && (
        <section className="wrap section">
          <h2>{t('cities')}</h2>
          <ul className="topics">{active.map((c) => <li key={c.slug}><Link href={`/${c.slug}`}>{pick(c.name, locale)}</Link> <span>{t('dayCount', { count: c.total })}</span></li>)}</ul>
        </section>
      )}

      {featured.items.length >= 3 && (
        <section className="wrap section">
          <h2>{t('featured')}</h2>
          <ul className="tiles">{featured.items.slice(0, featured.items.length >= 5 ? 5 : 3).map((event, i) => <PosterTile key={event.id} event={event} large={i === 0} />)}</ul>
        </section>
      )}

      {topics.length > 0 && <section className="wrap section">
        <h2>{t('categories')}</h2>
        <ul className="topics">
          {topics.map((c) => (
            <li key={c.id} style={{ '--topic': theme(c.slug).bg } as React.CSSProperties}>
              <Link href={city ? `/${city.slug}/${c.slug}` : `/events/${c.slug}`}>{pick(c.name, locale)}</Link> <span>{t('dayCount', { count: c.total })}</span>
            </li>
          ))}
        </ul>
      </section>}

      {shelf(t('workshops'), workshops.items, city ? `/${city.slug}/workshops` : '/events/workshops')}
      {shelf(t('online'), online.items, { pathname: '/events', query: { format: 'online' } })}

      <section className="invite">
        <div className="wrap invite-in">
          <div><h2>{t('createTitle')}</h2><p>{t('createText')}</p></div>
          <Link className="button" href="/organizer/events/new" prefetch={false} rel="nofollow">{tn('create')}</Link>
        </div>
      </section>

      {organizers.length > 0 && (
        <section className="wrap section">
          <h2>{t('organizers')}</h2>
          <ul className="names">{organizers.map((o) => <li key={o.slug}><Link href={`/organizers/${o.slug}`}>{o.name}</Link></li>)}</ul>
        </section>
      )}
      {(city ? city.seo[locale]?.body : page.body) && <section className="wrap section seo-text"><RichText text={(city ? city.seo[locale]?.body : page.body) ?? ''} /></section>}
      {!city && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: SITE_URL, inLanguage: locale }} />}
    </>
  );
}
