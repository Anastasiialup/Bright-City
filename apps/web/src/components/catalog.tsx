import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { addDays, fromKyiv, kyivDay, pick } from '@/lib/format';
import { absolute, listLd } from '@/lib/seo';
import type { Category, City } from '@/lib/types';
import { RichText } from './rich-text';
import { Breadcrumbs, Empty, EventList, JsonLd, Pagination } from './ui';

export type Search = Record<string, string | string[] | undefined>;
/** Єдиний порядок параметрів: з нього будуються всі посилання каталогу. */
const FILTERS = ['q', 'from', 'to', 'format', 'price', 'seats', 'shelter', 'accessible', 'organizer', 'sort'] as const;
type Filters = Partial<Record<(typeof FILTERS)[number], string>>;

export function readSearch(search: Search) {
  const one = (key: string) => (Array.isArray(search[key]) ? search[key][0] : search[key])?.trim().slice(0, 100) || undefined;
  const filters: Filters = Object.fromEntries(FILTERS.map((key) => [key, one(key)]).filter(([, value]) => value));
  for (const key of ['from', 'to'] as const) if (filters[key] && !/^\d{4}-\d{2}-\d{2}$/.test(filters[key])) delete filters[key];
  if (filters.sort === 'date') delete filters.sort;
  for (const key of ['shelter', 'accessible'] as const) if (filters[key] !== '1') delete filters[key];
  const page = Number(one('page') ?? 1);
  return { filters, page: Number.isInteger(page) && page > 0 ? page : 1, filtered: Object.keys(filters).length > 0 };
}
export const pagePath = (path: string, page: number, filters: Filters = {}) => {
  const query = new URLSearchParams(filters as Record<string, string>);
  if (page > 1) query.set('page', String(page));
  return query.size ? `${path}?${query}` : path;
};

type Props = {
  locale: Locale; path: string; search: Search; heading: string; intro?: string; body?: string;
  category?: Category; city?: City; organizer?: { slug: string; name: string };
};

export async function Catalog({ locale, path, search, heading, intro, body, category, city, organizer }: Props) {
  const { filters, page, filtered } = readSearch(search);
  const today = kyivDay();
  const { from, to, ...rest } = filters;
  const [t, tn, categories, facets, cities, result] = await Promise.all([
    getTranslations('events'), getTranslations('nav'), api.categories(city?.slug), api.facets(city?.slug), city ? [] : api.cities(),
    api.events({
      ...rest, page, locale, category: category?.slug, city: city?.slug, ...(organizer && { organizer: organizer.slug }),
      // «Від сьогодні» — це від цієї миті: сьогоднішні завершені події вже нецікаві
      from: from && from > today ? fromKyiv(`${from}T00:00`) : undefined,
      to: to ? fromKyiv(`${addDays(to, 1)}T00:00`) : undefined,
    }),
  ]);
  if (page > result.pages) notFound();

  const parent = category?.parentId ? categories.find((c) => c.id === category.parentId) : undefined;
  const branch = parent ?? category;
  const topicHref = (slug: string) => (city ? `/${city.slug}/${slug}` : `/events/${slug}`);
  // У місті показуємо лише теми, де щось відбувається
  const useful = (c: Category) => !city || c.total > 0 || c.slug === category?.slug;
  const active = cities.filter((c) => c.total > 0);
  const shown = (branch ? categories.filter((c) => c.parentId === branch.id) : categories.filter((c) => !c.parentId)).filter(useful);
  const select = (name: keyof Filters | 'city', label: string, options: [string, string][]) => (
    <label className="field"><span>{label}</span>
      <select name={name} defaultValue={(name !== 'city' && filters[name]) || ''}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
    </label>
  );
  const action = `${locale === 'en' ? '/en' : ''}${path}`;

  return (
    <div className="wrap page">
      <Breadcrumbs items={city
        ? [{ name: pick(city.name, locale), href: `/${city.slug}` }, { name: category ? pick(category.name, locale) : tn('allEvents') }]
        : category || organizer ? [{ name: tn('events'), href: '/events' }, ...(parent ? [{ name: pick(parent.name, locale), href: `/events/${parent.slug}` }] : []), { name: heading }]
        : [{ name: tn('events') }]} />
      <h1>{heading}</h1>
      {intro && <p className="lead">{intro}</p>}
      <div className="catalog-grid">
        <aside>
          <nav className="side-topics" aria-label={t('topics')}>
            <ul>
              {branch ? <>
                <li>{branch.slug === category?.slug && !organizer ? <span aria-current="page">{pick(branch.name, locale)}</span> : <Link href={topicHref(branch.slug)}>{pick(branch.name, locale)}</Link>}</li>
                {shown.map((c) => <li key={c.id} className="sub">{c.slug === category?.slug && !organizer ? <span aria-current="page">{pick(c.name, locale)}</span> : <Link href={topicHref(c.slug)}>{pick(c.name, locale)}</Link>}</li>)}
                <li><Link href={topicHref('events').replace('/events/events', '/events')}>{tn('allEvents')}</Link></li>
              </> : shown.map((c) => <li key={c.id}><Link href={topicHref(c.slug)}>{pick(c.name, locale)}</Link></li>)}
              {city && <li><Link href={category ? `/events/${category.slug}` : '/events'}>{tn('allUkraine')}</Link></li>}
            </ul>
          </nav>
          <details className="filters" open={filtered || undefined}>
            <summary>{t('filters')}</summary>
            <form action={action}>
              <label className="field"><span>{t('query')}</span><input type="search" name="q" defaultValue={filters.q} placeholder={t('queryPlaceholder')} maxLength={100} /></label>
              <div className="field-pair">
                <label className="field"><span>{t('from')}</span><input type="date" name="from" defaultValue={from} /></label>
                <label className="field"><span>{t('to')}</span><input type="date" name="to" defaultValue={to} /></label>
              </div>
              {select('format', t('format'), [['', t('anyFormat')], ['offline', t('offline')], ['online', t('online')]])}
              {select('price', t('cost'), [['', t('anyCost')], ['free', t('free')], ['paid', t('paid')]])}
              {select('seats', t('seats'), [['', t('anySeats')], ['available', t('seatsAvailable')], ['full', t('seatsFull')]])}
              {active.length > 1 && select('city', t('city'), [['', t('anyCity')], ...active.map((c): [string, string] => [c.slug, pick(c.name, locale)])])}
              {!organizer && select('organizer', t('organizer'), [['', t('anyOrganizer')], ...facets.organizers.map((o): [string, string] => [o.slug, o.name])])}
              <fieldset className="checks"><legend>{t('comfort')}</legend>
                {(['shelter', 'accessible'] as const).map((key) => <label key={key}><input type="checkbox" name={key} value="1" defaultChecked={filters[key] === '1'} />{t(key)}</label>)}
              </fieldset>
              {select('sort', t('sort'), [['', t('sortDate')], ['title', t('sortTitle')], ['popular', t('sortPopular')]])}
              <button className="button">{t('apply')}</button>
              {filtered && <Link href={path}>{t('reset')}</Link>}
            </form>
          </details>
        </aside>
        <section aria-label={heading}>
          <p className="found" role="status">{t('found', { count: result.total })}</p>
          {result.items.length ? <EventList events={result.items} level={2} /> : <Empty title={t('empty')}><p>{t('emptyText')}</p>{filtered && <Link className="button button-line" href={path}>{t('reset')}</Link>}</Empty>}
          <Pagination page={page} pages={result.pages} href={(n) => pagePath(path, n, filters)} />
          {body && !filtered && page === 1 && <div className="seo-text"><RichText text={body} /></div>}
        </section>
      </div>
      {!filtered && result.items.length > 0 && <JsonLd data={listLd(result.items.map((event) => ({ url: absolute(locale, `/events/${event.slug}`) })))} />}
    </div>
  );
}
