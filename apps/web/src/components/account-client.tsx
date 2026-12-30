'use client';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useRouter } from '@/i18n/navigation';
import { send, useSend } from '@/lib/send';
import type { Me, PayTo } from '@/lib/types';
import { Field, Input, values } from './fields';

export function LogoutButton() {
  const t = useTranslations('account');
  return <button className="link" onClick={async () => { await send('POST', 'auth/logout').catch(() => undefined); window.location.assign('/'); }}>{t('logout')}</button>;
}

export function VerifyBanner({ email }: { email: string }) {
  const t = useTranslations('account');
  const [done, setDone] = useState(false);
  const { pending, error, run } = useSend();
  return <p className="notice" role="status">{t('verifyBanner', { email })} {done ? <strong>{t('resent')}</strong> : <button className="link" disabled={pending} onClick={() => run(async () => { await send('POST', 'auth/verify/resend'); setDone(true); })}>{t('resend')}</button>}{error && <span className="error"> {error}</span>}</p>;
}

type Option = { value: string; label: string };
export function ProfileForms({ me, topics, cities }: { me: Me; topics: Option[]; cities: Option[] }) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const te = useTranslations('event');
  const router = useRouter();
  const profile = useSend();
  const password = useSend();
  const [saved, setSaved] = useState('');
  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaved('');
    const form = new FormData(event.currentTarget);
    void profile.run(async () => {
      await send('PATCH', 'auth/me', { name: form.get('name'), locale: form.get('locale'), interests: form.getAll('interests'), homeCityId: form.get('homeCityId') || null, reminders: form.has('reminders'), digest: form.has('digest') });
      setSaved('profile'); router.refresh();
    });
  };
  const savePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaved('');
    const form = event.currentTarget;
    void password.run(async () => { await send('POST', 'auth/password', values(form)); form.reset(); setSaved('password'); router.refresh(); });
  };
  return (
    <div className="settings">
      <form className="form" onSubmit={saveProfile}>
        <Input name="name" label={t('name')} defaultValue={me.name} autoComplete="name" required minLength={2} maxLength={80} error={profile.fields.name} />
        <Input label={ta('email')} value={me.email} readOnly />
        <fieldset className="chips"><legend>{t('interests')}</legend>{topics.map((topic) => <label key={topic.value}><input type="checkbox" name="interests" value={topic.value} defaultChecked={me.interests.includes(topic.value)} /><span>{topic.label}</span></label>)}</fieldset>
        <Field label={t('homeCity')}>{(props) => <select name="homeCityId" defaultValue={me.homeCityId ?? ''} {...props}><option value="">{t('noCity')}</option>{cities.map((city) => <option key={city.value} value={city.value}>{city.label}</option>)}</select>}</Field>
        <Field label={t('locale')}>{(props) => <select name="locale" defaultValue={me.locale} {...props}><option value="uk">{te('uk')}</option><option value="en">{te('en')}</option></select>}</Field>
        <fieldset className="checks"><legend>{t('letters')}</legend>
          <label><input type="checkbox" name="reminders" defaultChecked={me.reminders} />{t('reminders')}</label>
          <label><input type="checkbox" name="digest" defaultChecked={me.digest} />{t('digest')}</label>
        </fieldset>
        {profile.error && <p className="error" role="alert">{profile.error}</p>}
        <button className="button" disabled={profile.pending}>{t('save')}</button>
        {saved === 'profile' && <p className="done" role="status">{t('savedOk')}</p>}
      </form>
      <div className="stack">
        <TwoStep me={me} />
        <form className="form panel" onSubmit={savePassword}>
          <h2>{t('passwordTitle')}</h2>
          {me.hasPassword ? <Input name="current" type="password" label={ta('currentPassword')} autoComplete="current-password" required error={password.fields.current} /> : <p>{t('passwordNew')}</p>}
          <Input name="password" type="password" label={ta('newPassword')} hint={ta('passwordHint')} autoComplete="new-password" required minLength={8} error={password.fields.password} />
          {password.error && <p className="error" role="alert">{password.error}</p>}
          <button className="button button-line" disabled={password.pending}>{t('changePassword')}</button>
          {saved === 'password' && <p className="done" role="status">{t('changed')}</p>}
        </form>
        <DeleteAccount me={me} />
      </div>
    </div>
  );
}

function TwoStep({ me }: { me: Me }) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [done, setDone] = useState(false);
  const code = <Input name="code" label={ta('code')} hint={ta('codeHint')} inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9 ]{6,7}" error={fields.code} />;
  const submit = (path: string) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = values(event.currentTarget);
    void run(async () => { await send('POST', path, { ...data, code: data.code.replace(/\s/g, '') }); setSetup(null); setDone(path.endsWith('enable')); router.refresh(); });
  };
  return (
    <section className="panel form">
      <h2>{t('security')}{me.totp && <span className="state state-confirmed">{t('securityOn')}</span>}</h2>
      <p>{t('securityText')}</p>
      {done && <p className="done" role="status">{t('enabled')}</p>}
      {!me.hasPassword ? <p className="hint">{t('needPassword')}</p> : me.totp ? (
        <details><summary>{t('disable')}</summary><form className="form" onSubmit={submit('auth/2fa/disable')}><Input name="password" type="password" label={ta('currentPassword')} autoComplete="current-password" required error={fields.password} />{code}<button className="button button-line" disabled={pending}>{t('disable')}</button></form></details>
      ) : setup ? (
        <form className="form" onSubmit={submit('auth/2fa/enable')}>
          <p>{t('scanQr')}</p>
          <div className="totp-qr" role="img" aria-label="QR" dangerouslySetInnerHTML={{ __html: setup.qr }} />
          <p className="hint">{t('secret')}: <code>{setup.secret.match(/.{4}/g)?.join(' ')}</code></p>
          {code}<button className="button" disabled={pending}>{t('enable')}</button>
        </form>
      ) : <button className="button button-line" disabled={pending} onClick={() => run(async () => setSetup(await send<{ secret: string; qr: string }>('POST', 'auth/2fa/setup')))}>{t('setup')}</button>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function DeleteAccount({ me }: { me: Me }) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const { pending, error, fields, run } = useSend();
  return (
    <details className="panel">
      <summary>{t('delete')}</summary>
      <form className="form" onSubmit={(event) => { event.preventDefault(); const data = values(event.currentTarget); void run(async () => { await send('DELETE', 'auth/me', data); window.location.assign('/'); }); }}>
        <p>{t('deleteText')}</p>
        {me.hasPassword && <Input name="password" type="password" label={ta('currentPassword')} autoComplete="current-password" required error={fields.password} />}
        <Input name="confirm" type="email" label={t('deleteConfirm')} placeholder={me.email} autoComplete="off" required error={fields.confirm} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button button-danger" disabled={pending}>{t('deleteYes')}</button>
      </form>
    </details>
  );
}

export function Unfollow({ kind, slug }: { kind: 'city' | 'organizer'; slug: string }) {
  const t = useTranslations('account');
  const router = useRouter();
  const { pending, run } = useSend();
  return <button className="link" disabled={pending} onClick={() => run(async () => { await send('DELETE', 'me/follows', { kind, slug }); router.refresh(); })}>{t('stop')}</button>;
}

function Copy({ value, label }: { value: string; label: string }) {
  const t = useTranslations('account');
  const [done, setDone] = useState(false);
  return <button type="button" className="copy" aria-label={`${t('copy')}: ${label}`} onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }).catch(() => undefined)}>{done ? t('copied') : t('copy')}</button>;
}

/** Намальована картка отримувача. Дані покупця тут ніколи не запитуємо. */
export function BankCard({ payTo }: { payTo: PayTo }) {
  const t = useTranslations('account');
  return (
    <div className="bankcard">
      <svg viewBox="0 0 340 90" aria-hidden="true" preserveAspectRatio="xMaxYMax slice">
        {[[0, 50, 40], [44, 26, 46], [94, 60, 34], [132, 10, 38], [174, 40, 52], [230, 22, 36], [270, 48, 70]].map(([x, y, w], i) => (
          <g key={x}><path d={`M${x} 90V${y}h${w}V90z`} fill={['#24406b', '#2c4a7c', '#213a62'][i % 3]} />{Array.from({ length: Math.floor((w - 8) / 12) * Math.floor((86 - y) / 14) }, (_, n) => { const cols = Math.floor((w - 8) / 12); return <rect key={n} x={x + 7 + (n % cols) * 12} y={y + 8 + Math.floor(n / cols) * 14} width="6" height="8" fill={(n * 7 + i * 5) % 11 === 0 ? '#ffc93c' : '#182a45'} />; })}</g>
        ))}
      </svg>
      <span className="bankcard-bank">{payTo.bank}</span>
      <span className="bankcard-number">{payTo.card.match(/.{4}/g)?.join(' ')}</span>
      <span className="bankcard-holder">{payTo.holder}</span>
      <Copy value={payTo.card} label={t('payStep1')} />
    </div>
  );
}

export function PayForm({ code, amount, payTo, action }: { code: string; amount: string; payTo: PayTo; action: string }) {
  const t = useTranslations('account');
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  return (
    <>
      {payTo.test && <p className="notice notice-test">{t('payTest')}</p>}
      <ol className="pay-steps">
        <li><h2>{t('payStep1')}</h2><BankCard payTo={payTo} /><p className="pay-amount">{t('payAmount')} <strong>{amount}</strong></p></li>
        <li><h2>{t('payStep2')}</h2><p className="pay-code"><strong>{code}</strong><Copy value={code} label={t('payStep2')} /></p></li>
        <li><h2>{t('payStep3')}</h2>
          <form className="form" onSubmit={(event) => { event.preventDefault(); const data = values(event.currentTarget); void run(async () => { await send('POST', action, data); router.refresh(); }); }}>
            {action.startsWith('me/') && <Input name="note" label={t('payNote')} hint={t('payNoteHint')} maxLength={200} error={fields.note} />}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button" disabled={pending}>{t('payDone')}</button>
          </form>
        </li>
      </ol>
      <p className="hint">{t('paySafe')}</p>
    </>
  );
}

export function PrintButton() {
  const t = useTranslations('account');
  return <button className="link no-print" onClick={() => window.print()}>{t('print')}</button>;
}
