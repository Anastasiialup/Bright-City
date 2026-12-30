'use client';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useRouter } from '@/i18n/navigation';
import { send, useSend } from '@/lib/send';
import { PayForm } from './account-client';
import type { EventStatus, OrganizerProfile, PayTo } from '@/lib/types';
import { Area, Input, values } from './fields';

export function OrganizerForm({ organizer, email, next }: { organizer: OrganizerProfile | null; email: string; next?: string }) {
  const t = useTranslations('org');
  const tf = useTranslations('form');
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { pending, error, fields, run } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaved(false);
    const { uk, en, ...rest } = values(event.currentTarget);
    void run(async () => {
      await send('PUT', 'organizer/profile', { ...rest, description: { uk, en } });
      if (next) router.push(next); else { setSaved(true); router.refresh(); }
    });
  };
  return (
    <form className="form" onSubmit={submit}>
      <Input name="name" label={t('name')} defaultValue={organizer?.name} required minLength={2} maxLength={120} error={fields.name} />
      <Area name="uk" label={`${t('about')}, ${tf('uk').toLowerCase()}`} defaultValue={organizer?.description.uk} maxLength={5000} error={fields['description.uk']} />
      <Area name="en" label={`${t('about')}, ${tf('en').toLowerCase()}`} defaultValue={organizer?.description.en} maxLength={5000} error={fields['description.en']} />
      <Input name="website" type="url" label={t('website')} defaultValue={organizer?.website} placeholder="https://" error={fields.website} />
      <Input name="contactEmail" type="email" label={t('email')} defaultValue={organizer?.contactEmail ?? email} error={fields.contactEmail} />
      <Input name="contactPhone" type="tel" label={t('phone')} defaultValue={organizer?.contactPhone} placeholder="+380" error={fields.contactPhone} />
      <fieldset><legend>{t('payout')}</legend>
        <p className="hint">{t('payoutText')}</p>
        <Input name="payoutCard" label={t('payoutCard')} defaultValue={organizer?.payoutCard.replace(/(.{4})(?=.)/g, '$1 ')} inputMode="numeric" autoComplete="off" maxLength={23} placeholder="0000 0000 0000 0000" error={fields.payoutCard} />
        <Input name="payoutHolder" label={t('payoutHolder')} defaultValue={organizer?.payoutHolder} autoComplete="off" maxLength={80} error={fields.payoutHolder} />
        <Input name="payoutBank" label={t('payoutBank')} defaultValue={organizer?.payoutBank} autoComplete="off" maxLength={60} error={fields.payoutBank} />
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={pending}>{t('saveProfile')}</button>
      {saved && <p className="done" role="status">{t('saved')}</p>}
    </form>
  );
}

export function EventActions({ id, status, archived, over, series }: { id: string; status: EventStatus; archived: boolean; over: boolean; series: boolean }) {
  const t = useTranslations('org');
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const { pending, error, run } = useSend();
  const [all, setAll] = useState(false);
  const act = (action: string, body?: object) => run(async () => { await send('POST', `organizer/events/${id}/${action}`, body); setAsking(false); router.refresh(); });
  const duplicate = () => run(async () => { const copy = await send<{ id: string }>('POST', `organizer/events/${id}/duplicate`); router.push(`/organizer/events/${copy.id}/edit`); });
  return (
    <>
      <button className="link" disabled={pending} onClick={duplicate}>{t('duplicate')}</button>
      {archived ? <button className="link" disabled={pending} onClick={() => act('restore')}>{t('restore')}</button>
        : status === 'published' && !over ? <button className="link" onClick={() => setAsking(true)}>{t('cancelEvent')}</button>
          : <button className="link" disabled={pending} onClick={() => act('archive')}>{t('archive')}</button>}
      {asking && <div className="ask"><p>{t('cancelQuestion')}</p>{series && <div className="checks"><label><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />{t('cancelSeries')}</label></div>}<button className="button button-danger" disabled={pending} onClick={() => act('cancel', { series: all })}>{t('cancelYes')}</button><button className="button button-line" onClick={() => setAsking(false)}>{t('keep')}</button></div>}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export function MessageForm({ id }: { id: string }) {
  const t = useTranslations('org');
  const [sent, setSent] = useState<number | null>(null);
  const { pending, error, fields, run } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { text } = values(event.currentTarget);
    void run(async () => setSent((await send<{ sent: number }>('POST', `organizer/events/${id}/message`, { text })).sent));
  };
  if (sent !== null) return <p className="done" role="status">{t('messageSent', { count: sent })}</p>;
  return (
    <form className="form" onSubmit={submit}>
      <Area name="text" label={t('message')} hint={t('messageText')} required minLength={5} maxLength={3000} error={fields.text} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={pending}>{t('messageSend')}</button>
    </form>
  );
}

export function SettleButtons({ id, code }: { id: string; code: string }) {
  const t = useTranslations('org');
  const router = useRouter();
  const { pending, error, run } = useSend();
  const settle = (paid: boolean) => run(async () => { await send('POST', `organizer/events/${id}/orders/${code}`, { paid }); router.refresh(); });
  return <div className="actions"><button className="button button-small" disabled={pending} onClick={() => settle(true)}>{t('confirmPay')}</button><button className="link" disabled={pending} onClick={() => settle(false)}>{t('rejectPay')}</button>{error && <span className="error" role="alert">{error}</span>}</div>;
}

export function Team({ members, invites }: { members: { name: string; email: string }[]; invites: { email: string }[] }) {
  const t = useTranslations('org');
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const { pending, error, fields, run } = useSend();
  const remove = (email: string) => run(async () => { await send('DELETE', 'organizer/staff', { email }); router.refresh(); });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSent(false);
    const form = event.currentTarget;
    void run(async () => { await send('POST', 'organizer/staff', values(form)); form.reset(); setSent(true); router.refresh(); });
  };
  return (
    <>
      {members.length + invites.length === 0 ? <p>{t('teamEmpty')}</p> : <ul className="following">
        {members.map((person) => <li key={person.email}><span><strong>{person.name}</strong><br />{person.email}</span><button className="link" disabled={pending} onClick={() => remove(person.email)}>{t('teamRemove')}</button></li>)}
        {invites.map((person) => <li key={person.email}><span>{person.email} <span className="hint">({t('teamWaiting')})</span></span><button className="link" disabled={pending} onClick={() => remove(person.email)}>{t('teamRemove')}</button></li>)}
      </ul>}
      <form className="form" onSubmit={submit}>
        <Input name="email" type="email" label={t('teamEmail')} required autoComplete="off" error={fields.email} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending}>{t('teamInvite')}</button>
        {sent && <p className="done" role="status">{t('teamInvited')}</p>}
      </form>
    </>
  );
}

export function OrderPlan({ id, plan }: { id: string; plan: string }) {
  const t = useTranslations('org');
  const router = useRouter();
  const { pending, error, run } = useSend();
  return <><button className="button" disabled={pending} onClick={() => run(async () => { await send('POST', `organizer/events/${id}/promotions`, { plan }); router.refresh(); })}>{t('order')}</button>{error && <p className="error" role="alert">{error}</p>}</>;
}
export const PromotionPay = ({ id, code, amount, payTo }: { id: string; code: string; amount: string; payTo: PayTo }) => <PayForm code={code} amount={amount} payTo={payTo} action={`organizer/promotions/${id}/paid`} />;
