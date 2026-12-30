import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { dayNumber, month, pick, time, weekday } from '@/lib/format';
import type { EventCard } from '@/lib/types';
import { Poster } from './poster';

export const JsonLd = ({ data }: { data: object }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
);

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  const t = useTranslations('nav');
  return (
    <nav className="crumbs" aria-label={t('breadcrumbs')}>
      <ol>
        <li><Link href="/">{t('home')}</Link></li>
        {items.map((item) => <li key={item.name}>{item.href ? <Link href={item.href}>{item.name}</Link> : <span aria-current="page">{item.name}</span>}</li>)}
      </ol>
    </nav>
  );
}

export function Seats({ event }: { event: Pick<EventCard, 'capacity' | 'taken'> }) {
  const t = useTranslations('events');
  if (event.capacity === null) return null;
  const left = event.capacity - event.taken;
  if (left <= 0) return <span className="seats seats-none">{t('full')}</span>;
  // Точне число важливе, лише коли місць мало.
  return left <= 10 ? <span className="seats seats-few">{t('seatsLeft', { count: left })}</span> : <span className="seats">{t('seatsOpen')}</span>;
}

export function Price({ price, from }: { price: number; from?: boolean }) {
  const t = useTranslations('events');
  return <>{from ? t('priceFrom', { price }) : price ? t('price', { price }) : t('free')}</>;
}

const ICONS = {
  shelter: <path d="M12 2 3 6v6c0 5 3.8 8.6 9 10 5.2-1.4 9-5 9-10V6zM8 17v-5l4-3 4 3v5h-3v-3h-2v3z" fillRule="evenodd" />,
  wheelchair: <path d="M11 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4M10 7h2.2l.3 3H17v2h-4.3l.2 2H17a1 1 0 0 1 .9.6l2 4.5-1.8.8L16.3 16H12a1 1 0 0 1-1-.9zM9 11.2v2.2A4 4 0 1 0 14.5 18h2.1A6 6 0 1 1 9 11.2" />,
};
/** Позначки в списку. Повний опис є на сторінці події. */
export function Comfort({ event }: { event: Pick<EventCard, 'shelter' | 'accessibility'> }) {
  const t = useTranslations('events');
  const shelter = event.shelter === 'inside' || event.shelter === 'nearby';
  const wheelchair = event.accessibility.includes('wheelchair');
  if (!shelter && !wheelchair) return null;
  return (
    <span className="comfort">
      {shelter && <span title={t('shelter')}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS.shelter}</svg><span className="sr-only">{t('shelter')}</span></span>}
      {wheelchair && <span title={t('accessible')}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS.wheelchair}</svg><span className="sr-only">{t('accessible')}</span></span>}
    </span>
  );
}

export function Place({ event }: { event: Pick<EventCard, 'format' | 'city' | 'venue'> }) {
  const locale = useLocale();
  const t = useTranslations('events');
  return <>{event.format === 'online' ? t('online') : [pick(event.venue, locale), pick(event.city?.name, locale)].filter(Boolean).join(', ')}</>;
}

/** Рядок афіші: спершу дата, потім усе інше. */
export function EventRow({ event, level = 3 }: { event: EventCard; level?: 2 | 3 }) {
  const locale = useLocale();
  const t = useTranslations('events');
  const Heading = `h${level}` as 'h3';
  return (
    <li className="row">
      <time className="row-date" dateTime={event.startsAt}>
        <span className="row-num">{dayNumber(event.startsAt, locale)}</span>
        <span className="row-month">{month(event.startsAt, locale)}</span>
        <span className="row-week">{weekday(event.startsAt, locale)}, {time(event.startsAt, locale)}</span>
      </time>
      <Poster slug={event.slug} category={event.category.slug} image={event.image} alt={event.imageAlt} locale={locale} sizes="120px" className="row-poster" />
      <div className="row-body">
        <Heading><Link href={`/events/${event.slug}`}>{pick(event.title, locale)}</Link></Heading>
        <p>{pick(event.summary, locale)}</p>
        <p className="row-place"><Place event={event} /><Comfort event={event} />{event.moreDates > 0 && <span className="row-dates">{t('moreDates', { count: event.moreDates })}</span>}</p>
      </div>
      <div className="row-side">
        {event.promoted && <span className="ad">{t('ad')}</span>}
        <span className="row-price"><Price price={event.price} from={event.hasTypes} /></span>
        <Seats event={event} />
      </div>
    </li>
  );
}
export const EventList = ({ events, level }: { events: EventCard[]; level?: 2 | 3 }) => (
  <ul className="rows">{events.map((event) => <EventRow key={event.id} event={event} level={level} />)}</ul>
);

/** Афіша з назвою всередині, як на рекламній тумбі. */
export function PosterTile({ event, large }: { event: EventCard; large?: boolean }) {
  const locale = useLocale();
  const t = useTranslations('events');
  return (
    <li className={large ? 'tile tile-large' : 'tile'}>
      <Poster slug={event.slug} category={event.category.slug} image={event.image} alt={event.imageAlt} locale={locale} sizes={large ? '(max-width: 700px) 100vw, 50vw' : '(max-width: 700px) 50vw, 25vw'} />
      <div className="tile-text">
        <h3><Link href={`/events/${event.slug}`}>{pick(event.title, locale)}</Link></h3>
        <p><time dateTime={event.startsAt}>{weekday(event.startsAt, locale)}, {dayNumber(event.startsAt, locale)} {month(event.startsAt, locale)}, {time(event.startsAt, locale)}</time></p>
        <p><Price price={event.price} from={event.hasTypes} />{event.promoted && <span className="ad">{t('ad')}</span>}</p>
      </div>
    </li>
  );
}

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const t = useTranslations('events');
  if (pages <= 1) return null;
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="pages" aria-label={t('pagination')}>
      {page > 1 && <Link href={href(page - 1)} rel="prev">{t('prev')}</Link>}
      <ol>
        {near.map((n, i) => (
          <li key={n}>
            {i > 0 && n - near[i - 1] > 1 && <span aria-hidden="true">…</span>}
            {n === page ? <span aria-current="page">{n}</span> : <Link href={href(n)} aria-label={t('page', { page: n })}>{n}</Link>}
          </li>
        ))}
      </ol>
      {page < pages && <Link href={href(page + 1)} rel="next">{t('next')}</Link>}
    </nav>
  );
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>;
