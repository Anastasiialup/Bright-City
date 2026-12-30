import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import QRCode from 'qrcode';
import { PayForm, PrintButton } from '@/components/account-client';
import { Place } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { mine, requireMe } from '@/lib/api';
import { dateTime, longDate, pick, time } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import { SITE_URL } from '@/lib/site';
import type { L10n, MyEvent, OrderStatus, PayTo } from '@/lib/types';

export const generateMetadata = () => privateMetadata('account', 'ticketTitle');
type Order = {
  status: OrderStatus; code: string; quantity: number; amount: number; holdUntil: string | null; event: MyEvent & { onlineUrl: string };
  organizer: { name: string; slug: string; contactEmail: string; contactPhone: string }; payTo: PayTo | null;
  tickets: { code: string; holder: string; price: number; checkedInAt: string | null; type: L10n | null }[];
};

export default async function TicketPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await requireMe(`/account/tickets/${code}`);
  const [locale, t, te, order] = await Promise.all([getLocale(), getTranslations('account'), getTranslations('event'), mine<Order>(`me/orders/${encodeURIComponent(code)}`)]);
  if (!order || order.status === 'waitlist') notFound();
  const { event } = order;
  const problem = event.suspended ? t('suspended') : event.status !== 'published' ? t('eventCancelled') : '';
  const facts = (
    <dl className="facts">
      <div><dt>{te('when')}</dt><dd><strong>{longDate(event.startsAt, locale)}, {time(event.startsAt, locale)}</strong></dd></div>
      <div><dt>{te('where')}</dt><dd><strong><Place event={event} /></strong>{event.format === 'offline' && <><br />{[pick(event.address, locale), pick(event.city?.name, locale)].filter(Boolean).join(', ')}</>}</dd></div>
    </dl>
  );
  const title = <Link href={`/events/${event.slug}`}>{pick(event.title, locale)}</Link>;
  const back = <p className="no-print"><Link href="/account">{t('back')}</Link></p>;
  const contact = <ul className="contacts-line">{order.organizer.contactEmail && <li><a href={`mailto:${order.organizer.contactEmail}`}>{order.organizer.contactEmail}</a></li>}{order.organizer.contactPhone && <li><a href={`tel:${order.organizer.contactPhone.replace(/[^+\d]/g, '')}`}>{order.organizer.contactPhone}</a></li>}</ul>;

  if (problem) return <>{back}<h1>{title}</h1><p className="notice"><strong>{problem}</strong></p>{contact}</>;

  if (order.status !== 'confirmed') {
    const groups = order.tickets.reduce<Order['tickets'][]>((all, ticket) => { const same = all.find(([first]) => first.price === ticket.price && first.type?.uk === ticket.type?.uk); if (same) same.push(ticket); else all.push([ticket]); return all; }, []);
    return (
      <>
        {back}
        <div className="checkout">
          <div>
            <h1>{order.payTo ? t('payTitle') : t('reviewTitle')}</h1>
            <p className="lead">{order.payTo && order.holdUntil ? t('payLead', { until: dateTime(order.holdUntil, locale) }) : t('reviewText')}</p>
            {order.payTo && <PayForm code={order.code} amount={te('payable', { amount: order.amount })} payTo={order.payTo} action={`me/orders/${order.code}/paid`} />}
          </div>
          <aside className="ticket summary">
            <div className="facts"><strong className="summary-title">{title}</strong></div>
            {facts}
            <div className="register">
              <ul className="lines">{groups.map((list) => <li key={`${pick(list[0].type, locale)}${list[0].price}`}><span>{pick(list[0].type, locale) || t('ticket')} × {list.length}</span><span>{te('payable', { amount: list[0].price * list.length })}</span></li>)}</ul>
              <p className="register-total">{te('total')} <strong>{te('payable', { amount: order.amount })}</strong></p>
              <p>{t('order', { code: order.code })}</p>
              <p>{te('organizer')}: <Link href={`/organizers/${order.organizer.slug}`}>{order.organizer.name}</Link></p>{contact}
            </div>
          </aside>
        </div>
      </>
    );
  }

  const codes = await Promise.all(order.tickets.map((ticket) => QRCode.toString(`${SITE_URL}/checkin/${ticket.code}`, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' })));
  return (
    <>
      {back}
      {order.tickets.map((ticket, i) => (
        <div className="pass" key={ticket.code}>
          <div>
            {i === 0 ? <h1>{title}</h1> : <h2>{title}</h2>}
            {facts}
            <dl className="facts">
              <div><dt>{t('holder')}</dt><dd><strong>{ticket.holder}</strong></dd></div>
              {ticket.type && <div><dt>{t('type')}</dt><dd>{pick(ticket.type, locale)}</dd></div>}
              <div><dt>{te('organizer')}</dt><dd>{order.organizer.name}</dd></div>
            </dl>
          </div>
          <div className="pass-code">
            <div role="img" aria-label={`QR ${ticket.code}`} dangerouslySetInnerHTML={{ __html: codes[i] }} />
            <strong>{ticket.code}</strong>
            <span>{ticket.checkedInAt ? t('used') : order.tickets.length > 1 ? t('ticketN', { n: i + 1, total: order.tickets.length }) : t('showCode')}</span>
          </div>
        </div>
      ))}
      <div className="actions no-print" style={{ marginTop: '1.5rem' }}>
        {event.onlineUrl && <a className="button" href={event.onlineUrl} target="_blank" rel="noopener noreferrer">{t('stream')}</a>}
        <PrintButton /><Link href={`/events/${event.slug}`}>{te('cancel')}</Link>
      </div>
    </>
  );
}
