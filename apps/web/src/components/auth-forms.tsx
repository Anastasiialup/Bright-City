'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { send, SendError, useSend } from '@/lib/send';
import { track } from '@/lib/track';
import { Honeypot, Input, values } from './fields';

/** Повний перехід, а не router.push: шапка й кеш мають побачити новий сеанс. */
const useGo = () => { const prefix = useLocale() === 'en' ? '/en' : ''; return (path: string) => window.location.assign(prefix + path); };
const Alert = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);

function Social({ providers, next }: { providers: string[]; next: string }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  if (!providers.length) return null;
  const query = new URLSearchParams({ locale, next: (locale === 'en' ? '/en' : '') + next });
  return <div className="social">{providers.map((name) => <a key={name} className="button button-line" href={`/api/auth/${name}/start?${query}`}>{t(name as 'google')}</a>)}<p className="hint">{t('or')}</p></div>;
}

export function LoginForm({ providers, next, initialError }: { providers: string[]; next: string; initialError?: string }) {
  const t = useTranslations('auth');
  const te = useTranslations('errors');
  const go = useGo();
  const { pending, error, fields, run } = useSend();
  const [needCode, setNeedCode] = useState(false);
  // У шляху до квитка рахуємо лише тих, хто прийшов сюди зі сторінки події
  useEffect(() => { if (next.startsWith('/events/')) track('auth_view'); }, [next]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { code, ...data } = values(event.currentTarget);
    void run(async () => {
      try { await send('POST', 'auth/login', { ...data, ...(code && { code: code.replace(/\s/g, '') }) }); } catch (cause) {
        // Пароль правильний, лишився другий крок: це не помилка, а наступне поле
        if (cause instanceof SendError && cause.code === 'code_required' && !needCode) { setNeedCode(true); return; }
        throw cause;
      }
      go(next);
    });
  };
  const outside = initialError && te.has(initialError as 'unknown') ? te(initialError as 'unknown') : '';
  return (
    <div className="auth">
      <h1>{t('login')}</h1>
      <Alert text={error ? '' : outside} />
      <Social providers={providers} next={next} />
      <form className="form" onSubmit={submit}>
        <Input name="email" type="email" label={t('email')} autoComplete="email" required error={fields.email} />
        <Input name="password" type="password" label={t('password')} autoComplete="current-password" required error={fields.password} />
        {needCode && <Input name="code" label={t('code')} hint={t('codeHint')} inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={7} error={fields.code} />}
        <Alert text={error} />
        <button className="button" disabled={pending}>{t('loginButton')}</button>
      </form>
      <p><Link href="/forgot">{t('forgot')}</Link></p>
      <p>{t('noAccount')} <Link href={{ pathname: '/register', query: { next } }}>{t('registerButton')}</Link></p>
    </div>
  );
}

export function RegisterForm({ providers, next, captcha }: { providers: string[]; next: string; captcha: ReactNode }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const go = useGo();
  const { pending, error, fields, run } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = values(event.currentTarget);
    void run(async () => { await send('POST', 'auth/register', { ...data, locale }); go(next); });
  };
  return (
    <div className="auth">
      <h1>{t('register')}</h1>
      <Social providers={providers} next={next} />
      <form className="form" onSubmit={submit}>
        <Input name="name" label={t('name')} hint={t('nameHint')} autoComplete="name" required minLength={2} maxLength={80} error={fields.name} />
        <Input name="email" type="email" label={t('email')} autoComplete="email" required error={fields.email} />
        <Input name="password" type="password" label={t('password')} hint={t('passwordHint')} autoComplete="new-password" required minLength={8} maxLength={200} error={fields.password} />
        <Honeypot />{captcha}
        <p className="hint">{t.rich('agree', { terms: (text) => <Link href="/terms">{text}</Link>, privacy: (text) => <Link href="/privacy">{text}</Link> })}</p>
        <Alert text={error} />
        <button className="button" disabled={pending}>{t('registerButton')}</button>
      </form>
      <p>{t('hasAccount')} <Link href={{ pathname: '/login', query: { next } }}>{t('loginButton')}</Link></p>
    </div>
  );
}

export function ForgotForm({ captcha }: { captcha: ReactNode }) {
  const t = useTranslations('auth');
  const [done, setDone] = useState(false);
  const { pending, error, fields, run } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = values(event.currentTarget);
    void run(async () => { await send('POST', 'auth/reset/request', data); setDone(true); });
  };
  return (
    <div className="auth">
      <h1>{t('forgotTitle')}</h1>
      {done ? <p className="done" role="status">{t('forgotSent')}</p> : <>
        <p>{t('forgotText')}</p>
        <form className="form" onSubmit={submit}>
          <Input name="email" type="email" label={t('email')} autoComplete="email" required error={fields.email} />
          <Honeypot />{captcha}<Alert text={error} />
          <button className="button" disabled={pending}>{t('forgotButton')}</button>
        </form>
      </>}
    </div>
  );
}

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations('auth');
  const [done, setDone] = useState(false);
  const { pending, error, fields, run } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { password } = values(event.currentTarget);
    void run(async () => { await send('POST', 'auth/reset', { token, password }); setDone(true); });
  };
  return (
    <div className="auth">
      <h1>{t('resetTitle')}</h1>
      {done ? <><p className="done" role="status">{t('resetDone')}</p><Link className="button" href="/login">{t('loginButton')}</Link></> : (
        <form className="form" onSubmit={submit}>
          <Input name="password" type="password" label={t('newPassword')} hint={t('passwordHint')} autoComplete="new-password" required minLength={8} maxLength={200} error={fields.password} />
          <Alert text={error} />
          <button className="button" disabled={pending}>{t('resetButton')}</button>
        </form>
      )}
    </div>
  );
}

/** Підтвердження кнопкою: поштові сканери відкривають посилання й інакше «спалили» б токен. */
export function VerifyForm({ token }: { token: string }) {
  const t = useTranslations('auth');
  const [done, setDone] = useState(false);
  const { pending, error, run } = useSend();
  return (
    <div className="auth">
      <h1>{t('verifyTitle')}</h1>
      {done ? <><p className="done" role="status">{t('verifyDone')}</p><Link className="button" href="/account">{t('toAccount')}</Link></> : <>
        <Alert text={error} />
        <button className="button" disabled={pending} onClick={() => run(async () => { await send('POST', 'auth/verify', { token }); setDone(true); })}>{t('verifyButton')}</button>
      </>}
    </div>
  );
}
