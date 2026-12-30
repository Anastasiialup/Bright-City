import { getLocale, getTranslations } from 'next-intl/server';
import { LogoutButton, VerifyBanner } from '@/components/account-client';
import type { Search } from '@/components/catalog';
import { EventActions, OrganizerForm } from '@/components/organizer-client';
import { Empty } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { mine, requireMe } from '@/lib/api';
import { dateTime, pick } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { EventStatus, L10n } from '@/lib/types';

export const generateMetadata = () => privateMetadata('org', 'title');
type Row = { id: string; code: number; slug: string; status: EventStatus; title: L10n; startsAt: string; endsAt: string; capacity: number | null; taken: number; views: number; waitlist: number; checkedIn: number; rejectReason: string; deletedAt: string | null; seriesId: string | null; review: number; income: number };

export default async function OrganizerHome({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireMe('/organizer');
  const [locale, t, tev, tf, ta, tn, search] = await Promise.all([getLocale(), getTranslations('org'), getTranslations('event'), getTranslations('form'), getTranslations('account'), getTranslations('nav'), searchParams]);
  if (!me.organizer) {
    return (
      <div className="narrow">
        <h1>{t('becomeTitle')}</h1><p className="lead">{t('becomeText')}</p>
        {me.verified ? <div className="section"><OrganizerForm organizer={null} email={me.email} next="/organizer/events/new" /></div> : <><p className="notice">{t('needVerify')}</p><VerifyBanner email={me.email} /></>}
      </div>
    );
  }
  const events = (await mine<Row[]>('organizer/events')) ?? [];
  const sorted = [...events].sort((a, b) => Number(Boolean(a.deletedAt)) - Number(Boolean(b.deletedAt)));
  return (
    <>
      <div className="page-head"><h1>{t('title')}</h1><Link prefetch={false} className="button" href="/organizer/events/new">{t('new')}</Link></div>
      <div className="actions" style={{ margin: '1.25rem 0 2rem' }}>
        <Link prefetch={false} href="/organizer/profile">{t('profile')}</Link><Link prefetch={false} href={`/organizers/${me.organizer.slug}`}>{t('publicPage')}</Link><Link prefetch={false} href="/checkin">{t('scan')}</Link><Link prefetch={false} href="/organizer/team">{t('team')}</Link><Link prefetch={false} href="/account">{tn('account')}</Link>
        {me.role === 'admin' && <Link prefetch={false} href="/admin">{tn('admin')}</Link>}<LogoutButton />
      </div>
      {search.sent && <p className="done" role="status" style={{ marginBottom: '1.5rem' }}>{tf('submitted')}</p>}
      {sorted.length === 0 ? <Empty title={t('empty')}><p>{t('emptyText')}</p><Link prefetch={false} className="button" href="/organizer/events/new">{t('new')}</Link></Empty> : (
        <div className="scroll"><table>
          <thead><tr><th>{t('event')}</th><th>{t('state')}</th><th>{t('date')}</th><th className="num">{t('registered')}</th><th className="num">{t('queue')}</th><th className="num">{t('came')}</th><th className="num">{t('views')}</th><th className="num">{t('conversion')}</th><th className="num">{t('income')}</th></tr></thead>
          <tbody>{sorted.map((e) => (
            <tr key={e.id}>
              <td>
                <strong>{pick(e.title, locale)}</strong>{e.seriesId && <span className="hint"> ({t('seriesPart').toLowerCase()})</span>}
                {e.review > 0 && <p><Link prefetch={false} className="flag" href={`/organizer/events/${e.id}`}>{t('review')}: {e.review}</Link></p>}
                {e.status === 'rejected' && <p>{t('reason')}: {e.rejectReason}</p>}
                <div className="actions">
                  {e.status !== 'cancelled' && !e.deletedAt && <Link prefetch={false} href={`/organizer/events/${e.id}/edit`}>{t('edit')}</Link>}
                  <Link prefetch={false} href={`/organizer/events/${e.id}`}>{t('participants')}</Link>
                  {e.status === 'published' && !e.deletedAt && <Link prefetch={false} href={`/events/${e.slug}`}>{t('view')}</Link>}
                  {e.status === 'published' && !e.deletedAt && Date.parse(e.startsAt) > Date.now() && <Link prefetch={false} href={`/organizer/events/${e.id}/promote`}>{t('promote')}</Link>}
                  <EventActions id={e.id} status={e.status} archived={Boolean(e.deletedAt)} over={Date.parse(e.endsAt) < Date.now()} series={Boolean(e.seriesId)} />
                </div>
              </td>
              <td><span className={`state state-${e.deletedAt ? 'draft' : e.status}`}>{e.deletedAt ? t('archived') : t(`status.${e.status}`)}</span></td>
              <td>{dateTime(e.startsAt, locale)}</td>
              <td className="num">{e.taken}{e.capacity !== null && ` / ${e.capacity}`}</td><td className="num">{e.waitlist}</td><td className="num">{e.checkedIn}</td><td className="num">{e.views}</td>
              <td className="num">{e.views ? `${Math.min(100, Math.round((e.taken / e.views) * 100))}%` : '–'}</td><td className="num">{e.income ? tev('payable', { amount: e.income }) : '–'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {!me.verified && <p className="notice">{ta('verifyBanner', { email: me.email })}</p>}
    </>
  );
}
