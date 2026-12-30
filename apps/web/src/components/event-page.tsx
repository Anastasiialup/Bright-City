import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { dayMonth, imageSet, isoOffset, longDate, pick, time, weekday } from '@/lib/format';
import { absolute, breadcrumbLd } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import type { EventCard, EventFull } from '@/lib/types';
import { MapButton, Share, ViewCounter } from './event-client';
import { FollowButton } from './follow';
import { Gallery, Video } from './gallery';
import { Poster } from './poster';
import { RegisterBox } from './register-box';
import { RichText } from './rich-text';
import { Breadcrumbs, EventList, JsonLd, Price } from './ui';

export async function EventPage({ event, locale, missing }: { event: EventFull; locale: Locale; missing: boolean }) {
  const [t, tn, te] = await Promise.all([getTranslations('event'), getTranslations('nav'), getTranslations('events')]);
  const title = pick(event.title, locale);
  const heading = event.seo[locale]?.h1 || title;
  const path = `/events/${event.slug}`;
  const url = absolute(locale, path);
  const online = event.format === 'online';
  const place = [pick(event.venue, locale), pick(event.address, locale), pick(event.city?.name, locale)].filter(Boolean).join(', ');
  // Для мапи завжди українська адреса: Google знаходить її точніше
  const query = [event.address.uk, event.city?.name.uk].filter(Boolean).join(', ');
  const minutes = Math.round((Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60_000);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  const duration = h && m ? t('hoursMinutes', { hours: h, minutes: m }) : h ? t('hours', { hours: h }) : t('minutes', { minutes: m });
  const past = Date.parse(event.endsAt) < Date.now();
  const sameDay = longDate(event.startsAt, locale) === longDate(event.endsAt, locale);
  const image = event.image ? SITE_URL + imageSet(event.image).src : `${url}/og`;
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: title, dates: `${stamp(event.startsAt)}/${stamp(event.endsAt)}`, details: `${pick(event.summary, locale)}\n${url}`, location: online ? te('online') : place,
  })}`;
  // Подія в місті веде до міста й теми в ньому, онлайн-подія — до загального каталогу
  const crumbs = event.city ? [
    { name: pick(event.city.name, locale), href: `/${event.city.slug}` },
    { name: pick(event.category.name, locale), href: `/${event.city.slug}/${event.category.slug}` },
  ] : [
    { name: tn('events'), href: '/events' },
    ...(event.parentCategory ? [{ name: pick(event.parentCategory.name, locale), href: `/events/${event.parentCategory.slug}` }] : []),
    { name: pick(event.category.name, locale), href: `/events/${event.category.slug}` },
  ];
  const shelf = (label: string, items: EventCard[]) => items.length > 0 && <section className="section"><h2>{label}</h2><EventList events={items} /></section>;
  const { organizer } = event;

  return (
    <article className="wrap page event">
      <Breadcrumbs items={[...crumbs, { name: title }]} />
      <div className="event-grid">
        <header className="event-head">
          {event.status === 'cancelled' ? <p className="flag">{te('cancelled')}</p> : past && <p className="flag">{te('past')}</p>}
          <h1 lang={missing ? 'uk' : undefined}>{heading}</h1>
          {missing && <p className="notice">{t('translationMissing')}</p>}
          <p className="lead" lang={missing ? 'uk' : undefined}>{pick(event.summary, locale)}</p>
        </header>

        <aside className="ticket">
          <dl className="facts">
            <div><dt>{t('when')}</dt><dd><time dateTime={isoOffset(event.startsAt)}><strong>{dayMonth(event.startsAt, locale)}, {weekday(event.startsAt, locale, 'long')}</strong><br />{time(event.startsAt, locale)}–{sameDay ? '' : `${dayMonth(event.endsAt, locale)}, `}{time(event.endsAt, locale)}</time></dd></div>
            <div><dt>{t('where')}</dt><dd>{online ? <strong>{te('online')}</strong> : <><strong>{pick(event.venue, locale) || pick(event.city?.name, locale)}</strong><br />{[pick(event.address, locale), pick(event.city?.name, locale)].filter(Boolean).join(', ')}</>}</dd></div>
            <div><dt>{t('price')}</dt><dd><strong><Price price={event.price} from={event.ticketTypes.some((type) => type.price !== event.price)} /></strong></dd></div>
          </dl>
          <RegisterBox eventId={event.id} slug={event.slug} price={event.price} maxPerOrder={event.maxPerOrder} types={event.ticketTypes.map((type) => ({ id: type.id, name: pick(type.name, locale), price: type.price }))} capacity={event.capacity} taken={event.taken} startsAt={event.startsAt} cancelled={event.status === 'cancelled'} google={google} ics={`${locale === 'en' ? '/en' : ''}${path}/calendar.ics`} />
          {event.otherDates.length > 0 && (
            <nav className="dates" aria-label={t('otherDates')}><strong>{t('otherDates')}</strong><ul>{event.otherDates.map((date) => <li key={date.slug}><Link href={`/events/${date.slug}`}>{weekday(date.startsAt, locale)}, {dayMonth(date.startsAt, locale)}, {time(date.startsAt, locale)}</Link></li>)}</ul></nav>
          )}
        </aside>

        <div className="event-body">
          <Poster slug={event.slug} category={event.category.slug} image={event.image} alt={event.imageAlt.uk ? event.imageAlt : event.title} locale={locale} sizes="(max-width: 900px) 100vw, 60vw" priority className="event-poster" />
          <section lang={missing ? 'uk' : undefined}><h2>{t('about')}</h2><RichText text={pick(event.description, locale)} top={3} /></section>
          {event.gallery.length > 0 && <section><h2>{t('photos')}</h2><Gallery photos={event.gallery.map((photo) => ({ ...imageSet(photo.url), full: photo.url, alt: pick(photo.alt, locale) }))} /></section>}
          {event.videoUrl && <section><h2>{t('video')}</h2><Video url={event.videoUrl} title={title} /></section>}
          {event.program.length > 0 && <section><h2>{t('program')}</h2><ol className="program">{event.program.map((item) => <li key={item.time + item.text.uk}><time>{item.time}</time><span>{pick(item.text, locale)}</span></li>)}</ol></section>}
          {event.speakers.length > 0 && <section><h2>{t('speakers')}</h2><ul className="speakers">{event.speakers.map((person) => <li key={person.name}><strong>{person.name}</strong> {pick(person.role, locale)}</li>)}</ul></section>}
          <section>
            <h2>{t('terms')}</h2>
            <RichText text={pick(event.terms, locale) || (event.price ? t('termsPaid') : t('termsDefault'))} top={3} />
            <dl className="specs">
              <div><dt>{t('duration')}</dt><dd>{duration}</dd></div>
              <div><dt>{t('language')}</dt><dd>{t(event.language)}</dd></div>
              <div><dt>{t('age')}</dt><dd>{event.ageLimit ? t('ageFrom', { age: event.ageLimit }) : t('anyAge')}</dd></div>
              <div><dt>{t('category')}</dt><dd><Link href={`/events/${event.category.slug}`}>{pick(event.category.name, locale)}</Link></dd></div>
              <div><dt>{t('code')}</dt><dd>{event.code}</dd></div>
            </dl>
          </section>
          {!online && (
            <section>
              <h2>{t('comfort')}</h2>
              <ul className="comfort-list">
                <li className={event.shelter === 'inside' || event.shelter === 'nearby' ? 'yes' : 'no'}><strong>{t(`shelter.${event.shelter}`)}</strong>{pick(event.shelterNote, locale) && <> {pick(event.shelterNote, locale)}</>}</li>
                {event.accessibility.map((key) => <li key={key} className="yes">{t(`access.${key}`)}</li>)}
                {event.accessibility.length === 0 && <li className="no">{t('noAccess')}</li>}
              </ul>
            </section>
          )}
          {online ? event.hasStream && !past && <p className="notice">{t('streamHidden')}</p> : (
            <section><h2>{t('where')}</h2><p>{place}</p><MapButton query={query} title={t('mapTitle', { place })} /></section>
          )}
          <section>
            <h2>{t('organizer')}</h2>
            <p><strong><Link href={`/organizers/${organizer.slug}`}>{organizer.name}</Link></strong></p>
            <RichText text={pick(organizer.description, locale)} top={3} />
            <FollowButton kind="organizer" slug={organizer.slug} />
            <ul className="contacts-line">
              {organizer.contactEmail && <li><a href={`mailto:${organizer.contactEmail}`}>{organizer.contactEmail}</a></li>}
              {organizer.contactPhone && <li><a href={`tel:${organizer.contactPhone.replace(/[^+\d]/g, '')}`}>{organizer.contactPhone}</a></li>}
              {organizer.website && <li><a href={organizer.website} rel="nofollow ugc noopener" target="_blank">{new URL(organizer.website).hostname}</a></li>}
            </ul>
          </section>
          <section><h2>{t('safety')}</h2><p>{t('safetyText')} <Link href="/contacts">{t('report')}</Link></p></section>
          {event.tags.length > 0 && <ul className="tags" aria-label={t('tags')}>{event.tags.map((tag) => <li key={tag}><Link href={{ pathname: '/events', query: { q: tag } }} rel="nofollow" prefetch={false}>{tag}</Link></li>)}</ul>}
          <Share url={url} title={title} />
        </div>
      </div>
      {shelf(t('recommended'), event.recommended)}
      {shelf(t('similar'), event.similar)}
      {shelf(t('byOrganizer'), event.byOrganizer.filter((item) => ![...event.similar, ...event.recommended].some((other) => other.id === item.id)))}

      <ViewCounter eventId={event.id} />
      <JsonLd data={breadcrumbLd([{ name: tn('home'), url: absolute(locale, '/') }, ...crumbs.map((c) => ({ name: c.name, url: absolute(locale, c.href) })), { name: title, url }])} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Event', name: title, description: pick(event.summary, locale), image: [image, ...event.gallery.map((photo) => SITE_URL + photo.url)], url, inLanguage: event.language,
        startDate: isoOffset(event.startsAt), endDate: isoOffset(event.endsAt),
        eventStatus: `https://schema.org/${event.status === 'cancelled' ? 'EventCancelled' : 'EventScheduled'}`,
        eventAttendanceMode: `https://schema.org/${online ? 'Online' : 'Offline'}EventAttendanceMode`,
        location: online ? { '@type': 'VirtualLocation', url } : {
          '@type': 'Place', name: pick(event.venue, locale) || place,
          address: { '@type': 'PostalAddress', streetAddress: pick(event.address, locale), addressLocality: pick(event.city?.name, locale), addressCountry: 'UA' },
        },
        organizer: { '@type': 'Organization', name: organizer.name, url: absolute(locale, `/organizers/${organizer.slug}`) },
        ...(event.speakers.length && { performer: event.speakers.map((person) => ({ '@type': 'Person', name: person.name })) }),
        isAccessibleForFree: event.price === 0,
        offers: (event.ticketTypes.length ? event.ticketTypes : [{ name: null, price: event.price, capacity: null, taken: 0 }]).map((type) => ({
          '@type': 'Offer', url, ...(type.name && { name: pick(type.name, locale) }), price: type.price, priceCurrency: 'UAH', validFrom: event.publishedAt ? isoOffset(event.publishedAt) : undefined,
          availability: `https://schema.org/${(event.capacity !== null && event.taken >= event.capacity) || (type.capacity !== null && type.taken >= type.capacity) ? 'SoldOut' : 'InStock'}`,
        })),
        publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
      }} />
    </article>
  );
}
