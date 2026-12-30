'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { send, useSend } from '@/lib/send';
import { track } from '@/lib/track';
import type { OrderStatus } from '@/lib/types';

type State = { signedIn: boolean; capacity: number | null; taken: number; saved: boolean; types: { id: string; left: number | null }[]; registration: { status: Exclude<OrderStatus, 'cancelled'>; code: string; quantity: number } | null };
type Props = {
  eventId: string; slug: string; price: number; maxPerOrder: number; types: { id: string; name: string; price: number }[]; capacity: number | null; taken: number;
  startsAt: string; cancelled: boolean; google: string; ics: string;
};

export function RegisterBox({ eventId, slug, price, maxPerOrder, types, capacity, taken, startsAt, cancelled, google, ics }: Props) {
  const t = useTranslations('event');
  const te = useTranslations('events');
  const { pending, error, run } = useSend();
  const [state, setState] = useState<State | null>(null);
  const [asking, setAsking] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({ [types[0]?.id ?? '']: 1 });
  const [names, setNames] = useState<string[]>([]);
  const [started, setStarted] = useState(false);
  const load = () => send<State>('GET', `events/${eventId}/state`).then(setState).catch(() => undefined);
  useEffect(() => { void load(); }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setStarted(Date.parse(startsAt) <= Date.now()), [startsAt]);

  const seats = state ?? { capacity, taken };
  const lines = types.length ? types : [{ id: '', name: '', price }];
  const quantity = lines.reduce((sum, line) => sum + (counts[line.id] ?? 0), 0);
  const amount = lines.reduce((sum, line) => sum + (counts[line.id] ?? 0) * line.price, 0);
  const free = seats.capacity === null ? Infinity : seats.capacity - seats.taken;
  const full = free <= 0 || quantity > free || lines.some((line) => { const left = state?.types.find((type) => type.id === line.id)?.left ?? null; return left !== null && (counts[line.id] ?? 0) > left; });
  const mine = state?.registration;
  const step = (id: string, by: number) => setCounts((old) => ({ ...old, [id]: Math.max(types.length ? 0 : 1, (old[id] ?? 0) + by) }));

  const register = () => {
    track('register_open');
    return run(async () => {
      await send('POST', `events/${eventId}/registration`, { items: lines.filter((line) => counts[line.id]).map((line) => ({ typeId: line.id || null, quantity: counts[line.id] })), names: names.slice(0, quantity) });
      await load();
    });
  };
  const cancel = () => run(async () => { await send('DELETE', `events/${eventId}/registration`); setAsking(false); await load(); });

  const status = mine && {
    confirmed: { title: t('registered'), text: mine.quantity > 1 ? t('ticketsCount', { count: mine.quantity }) : '', button: t('openTicket') },
    waitlist: { title: t('waiting'), text: t('waitingText'), button: '' },
    awaiting: { title: t('awaiting'), text: t('awaitingText'), button: t('pay') },
    review: { title: t('review'), text: t('reviewText'), button: t('openOrder') },
  }[mine.status];

  return (
    <div className="register">
      {cancelled ? <p><strong>{te('cancelled')}.</strong> {t('cancelledText')}</p>
        : started && !mine ? <p><strong>{t('closed')}.</strong> {t('closedText')}</p>
        : mine && status ? (
          <>
            <p className="register-ok" role="status"><strong>{status.title}</strong>{status.text && <><br />{status.text}</>}</p>
            {status.button && <Link className="button" href={`/account/tickets/${mine.code}`} prefetch={false}>{status.button}</Link>}
            {!started && (asking ? (
              <div className="ask"><p>{t('cancelQuestion')}</p><button className="button button-danger" disabled={pending} onClick={cancel}>{t('confirmCancel')}</button><button className="button button-line" onClick={() => setAsking(false)}>{t('keep')}</button></div>
            ) : <button className="link" onClick={() => setAsking(true)}>{t('cancel')}</button>)}
          </>
        ) : (
          <>
            {(types.length > 0 || maxPerOrder > 1) && (
              <ul className="pick" aria-label={types.length ? t('chooseTickets') : t('quantity')}>
                {lines.map((line) => {
                  const n = counts[line.id] ?? 0;
                  const left = state?.types.find((type) => type.id === line.id)?.left ?? null;
                  return (
                    <li key={line.id}>
                      <span>{line.name || t('quantity')}{line.name && <><br /><small>{line.price ? te('price', { price: line.price }) : te('free')}{left !== null && left <= 10 && <>, {left > 0 ? t('ticketsLeft', { count: left }) : t('soldOut')}</>}</small></>}</span>
                      <span className="stepper">
                        <button type="button" aria-label={`${t('less')}: ${line.name || t('quantity')}`} disabled={n <= (types.length ? 0 : 1)} onClick={() => step(line.id, -1)}>−</button>
                        <output aria-live="polite">{n}</output>
                        <button type="button" aria-label={`${t('more')}: ${line.name || t('quantity')}`} disabled={quantity >= maxPerOrder} onClick={() => step(line.id, 1)}>+</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {quantity > 1 && state?.signedIn && (
              <details className="guests"><summary>{t('guestNames')}</summary><p className="hint">{t('guestHint')}</p>
                {Array.from({ length: quantity }, (_, i) => <input key={i} aria-label={t('guestName', { n: i + 1 })} placeholder={t('guestName', { n: i + 1 })} maxLength={80} value={names[i] ?? ''} onChange={(e) => setNames((old) => { const next = [...old]; next[i] = e.target.value; return Array.from(next, (name) => name ?? ''); })} />)}
              </details>
            )}
            {amount > 0 && <p className="register-total">{t('total')} <strong>{t('payable', { amount })}</strong></p>}
            {state && !state.signedIn
              ? <Link className="button" href={{ pathname: '/login', query: { next: `/events/${slug}` } }} rel="nofollow" onClick={() => track('register_open')}>{t('loginToRegister')}</Link>
              : <button className="button" disabled={pending || !state || quantity < 1} onClick={register}>{full ? t('joinWaitlist') : t('register')}</button>}
            <p className="register-seats">{full ? t('fullText') : seats.capacity === null ? t('noLimit') : t('taken', { taken: seats.taken, capacity: seats.capacity })}</p>
          </>
        )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="register-more">
        {state?.signedIn && <button className="link" aria-pressed={state.saved} onClick={() => run(async () => { const { saved } = await send<{ saved: boolean }>(state.saved ? 'DELETE' : 'PUT', `events/${eventId}/saved`); setState({ ...state, saved }); })}>{state.saved ? t('saved') : t('save')}</button>}
        {!cancelled && !started && <><a href={google} target="_blank" rel="noopener nofollow">{t('calendar')}</a><a href={ics} rel="nofollow" download>{t('ics')}</a></>}
      </div>
    </div>
  );
}
