import { getLocale, getTranslations } from 'next-intl/server';
import { LogoutButton, ProfileForms, Unfollow, VerifyBanner } from '@/components/account-client';
import type { Search } from '@/components/catalog';
import { Poster } from '@/components/poster';
import { Empty, EventList, Place } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api, mine, requireMe } from '@/lib/api';
import { dayNumber, month, pick, time, weekday } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { EventCard, L10n, MyEvent, MyRegistration } from '@/lib/types';

export const generateMetadata = () => privateMetadata('account', 'title');
type Follow = { organizer: { slug: string; name: string } | null; city: { slug: string; name: L10n } | null };
const TABS = ['tickets', 'forYou', 'following', 'saved', 'history', 'profile'] as const;

export default async function Account({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireMe('/account');
  const [locale, t, te, tev, to, search, data] = await Promise.all([
    getLocale(), getTranslations('account'), getTranslations('events'), getTranslations('event'), getTranslations('org'), searchParams, mine<{ items: MyRegistration[]; saved: MyEvent[] }>('me/registrations'),
  ]);
  const tab = TABS.find((name) => name === search.tab) ?? 'tickets';
  const [follows, recommended, categories, cities] = await Promise.all([
    tab === 'following' ? mine<Follow[]>('me/follows') : null, tab === 'forYou' ? mine<{ items: EventCard[] }>('me/recommended') : null, tab === 'profile' ? api.categories() : [], tab === 'profile' ? api.cities() : [],
  ]);
  const items = data?.items ?? [];
  const now = Date.now();
  const ahead = items.filter((item) => Date.parse(item.event.endsAt) >= now);
  const history = items.filter((item) => Date.parse(item.event.endsAt) < now && item.status === 'confirmed').reverse();

  const row = (event: MyEvent, href: string, side: React.ReactNode, key: string) => (
    <li className="row" key={key}>
      <time className="row-date" dateTime={event.startsAt}><span className="row-num">{dayNumber(event.startsAt, locale)}</span><span className="row-month">{month(event.startsAt, locale)}</span><span className="row-week">{weekday(event.startsAt, locale)}, {time(event.startsAt, locale)}</span></time>
      <Poster slug={event.slug} category={event.category.slug} image={event.image} alt={event.imageAlt} locale={locale} sizes="120px" className="row-poster" />
      <div className="row-body"><h2><Link prefetch={false} href={href}>{pick(event.title, locale)}</Link></h2><p className="row-place"><Place event={event} /></p></div>
      <div className="row-side">{event.status === 'cancelled' || event.suspended ? <span className="state state-cancelled">{te('cancelled')}</span> : side}</div>
    </li>
  );
  const empty = (title: string, text?: string) => <Empty title={title}>{text && <p>{text}</p>}<Link prefetch={false} className="button" href="/events">{t('find')}</Link></Empty>;

  return (
    <>
      <div className="page-head"><h1>{t('title')}</h1><div className="actions">{me.canScan && <Link prefetch={false} href="/checkin">{t('scanTickets')}</Link>}<Link prefetch={false} href="/organizer">{to('title')}</Link><LogoutButton /></div></div>
      {!me.verified && <VerifyBanner email={me.email} />}
      <nav className="tabs">{TABS.map((name) => name === tab ? <span key={name} aria-current="page">{t(name)}</span> : <Link prefetch={false} key={name} href={{ pathname: '/account', query: { tab: name } }}>{t(name)}</Link>)}</nav>
      {tab === 'tickets' && (ahead.length ? <ul className="rows">{ahead.map((item) => row(item.event, item.status === 'waitlist' ? `/events/${item.event.slug}` : `/account/tickets/${item.code}`, <span className={`state state-${item.status}`}>{item.status === 'confirmed' ? tev('ticketsCount', { count: item.quantity }) : t(item.status)}</span>, item.code))}</ul> : empty(t('noTickets'), t('noTicketsText')))}
      {tab === 'forYou' && (recommended?.items.length ? <EventList events={recommended.items} level={2} /> : <Empty title={t('forYou')}><p>{t('forYouText')}</p><Link prefetch={false} className="button" href="/account?tab=profile">{t('profile')}</Link></Empty>)}
      {tab === 'following' && (follows?.length ? (
        <ul className="following">{follows.map((row) => {
          const kind = row.city ? 'city' as const : 'organizer' as const;
          const slug = (row.city ?? row.organizer)!.slug;
          return <li key={kind + slug}><Link prefetch={false} href={kind === 'city' ? `/${slug}` : `/organizers/${slug}`}>{row.city ? pick(row.city.name, locale) : row.organizer!.name}</Link><Unfollow kind={kind} slug={slug} /></li>;
        })}</ul>
      ) : empty(t('noFollowing'), t('noFollowingText')))}
      {tab === 'saved' && (data?.saved.length ? <ul className="rows">{data.saved.map((event) => row(event, `/events/${event.slug}`, null, event.id))}</ul> : empty(t('noSaved'), t('noSavedText')))}
      {tab === 'history' && (history.length ? <ul className="rows">{history.map((item) => row(item.event, `/events/${item.event.slug}`, item.came > 0 && <span className="state state-confirmed">{t('attended')}</span>, item.code))}</ul> : empty(t('noHistory')))}
      {tab === 'profile' && <ProfileForms me={me} topics={categories.filter((c) => !c.parentId).map((c) => ({ value: c.slug, label: pick(c.name, locale) }))} cities={cities.map((c) => ({ value: c.id, label: pick(c.name, locale) }))} />}
    </>
  );
}
