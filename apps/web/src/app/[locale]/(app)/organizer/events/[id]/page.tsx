import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { MessageForm, SettleButtons } from '@/components/organizer-client';
import { Breadcrumbs } from '@/components/ui';
import { mine, requireMe } from '@/lib/api';
import { dateTime, pick } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { EventDraft, L10n, OrderStatus } from '@/lib/types';

export const generateMetadata = () => privateMetadata('org', 'participants');
type Data = { event: EventDraft; items: { name: string; email: string; status: OrderStatus; code: string; joinedAt: string; quantity: number; amount: number; payNote: string; tickets: { code: string; holder: string; checkedInAt: string | null; type: L10n | null }[] }[] };

export default async function Participants({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireMe(`/organizer/events/${id}`);
  const [locale, t, te, data] = await Promise.all([getLocale(), getTranslations('org'), getTranslations('event'), mine<Data>(`organizer/events/${encodeURIComponent(id)}/participants`)]);
  if (!data) notFound();
  const { event, items } = data;
  return (
    <>
      <Breadcrumbs items={[{ name: t('title'), href: '/organizer' }, { name: pick(event.title, locale) }]} />
      <div className="page-head"><h1>{t('participants')}</h1>{items.length > 0 && <a className="button button-line" href={`/api/organizer/events/${id}/participants.csv`} download>{t('csv')}</a>}</div>
      <p className="lead">{pick(event.title, locale)}, {dateTime(event.startsAt, locale)}</p>
      {items.length === 0 ? <p className="section">{t('noParticipants')}</p> : (
        <div className="scroll section"><table>
          <thead><tr><th>{t('participant')}</th><th>{t('state')}</th><th>{t('tickets')}</th><th className="num">{t('amount')}</th><th>{t('code')}</th><th>{t('joined')}</th></tr></thead>
          <tbody>{items.map((r) => <tr key={r.code}><td><strong>{r.name}</strong><br /><a href={`mailto:${r.email}`}>{r.email}</a></td><td><span className={`state state-${r.status}`}>{t(`regStatus.${r.status}`)}</span>{r.payNote && <p>{t('payNote')}: {r.payNote}</p>}{(r.status === 'review' || r.status === 'awaiting') && <SettleButtons id={id} code={r.code} />}</td><td><ul>{r.tickets.map((seat) => <li key={seat.code}>{seat.holder}{seat.type && `, ${pick(seat.type, locale)}`}{seat.checkedInAt && <span className="hint"> ({t('came').toLowerCase()} {dateTime(seat.checkedInAt, locale)})</span>}</li>)}</ul></td><td className="num">{r.amount ? te('payable', { amount: r.amount }) : '–'}</td><td>{r.code}</td><td>{dateTime(r.joinedAt, locale)}</td></tr>)}</tbody>
        </table></div>
      )}
      {event.status === 'published' && items.length > 0 && <section className="section"><MessageForm id={id} /></section>}
    </>
  );
}
