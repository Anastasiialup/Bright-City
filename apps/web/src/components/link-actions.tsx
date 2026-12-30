'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { send, useSend } from '@/lib/send';

/** Дія після посилання з листа. Завжди кнопкою: поштові сканери самі відкривають посилання. */
export function AcceptInvite({ token }: { token: string }) {
  const t = useTranslations('invite');
  const [done, setDone] = useState(false);
  const { pending, error, run } = useSend();
  return (
    <div className="auth"><h1>{t('title')}</h1>
      {done ? <><p className="done" role="status">{t('done')}</p><Link className="button" href="/checkin">{t('scan')}</Link></> : <>
        <p>{t('text')}</p>{error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending} onClick={() => run(async () => { await send('POST', 'organizer/staff/accept', { token }); setDone(true); })}>{t('accept')}</button></>}
    </div>
  );
}

export function MailChoice({ kind, token }: { kind: string; token: string }) {
  const t = useTranslations('unsubscribe');
  const [done, setDone] = useState(false);
  const { pending, error, run } = useSend();
  const confirm = kind === 'confirm';
  if (!['news', 'digest', 'reminders', 'confirm'].includes(kind) || !token) return <div className="auth"><h1>{t('title')}</h1><p>{t('bad')}</p></div>;
  return (
    <div className="auth"><h1>{confirm ? t('confirmTitle') : t('title')}</h1>
      {done ? <p className="done" role="status">{confirm ? t('confirmDone') : t('done')}</p> : <>
        <p>{t(kind as 'news')}</p>{error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending} onClick={() => run(async () => { await (confirm ? send('POST', 'content/subscribe/confirm', { kind, token }) : send('POST', `content/unsubscribe?${new URLSearchParams({ kind, token })}`)); setDone(true); })}>{confirm ? t('confirmButton') : t('button')}</button></>}
    </div>
  );
}
