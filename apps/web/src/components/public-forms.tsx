'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';
import { send, useSend } from '@/lib/send';
import { Area, Field, Honeypot, Input, values } from './fields';

function useForm(path: string, extra: Record<string, string> = {}) {
  const [done, setDone] = useState(false);
  const { run, ...state } = useSend();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = values(event.currentTarget);
    void run(async () => { await send('POST', path, { ...data, ...extra }); setDone(true); });
  };
  return { ...state, done, submit };
}
const Alert = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);

export function ContactForm({ captcha }: { captcha: ReactNode }) {
  const t = useTranslations('contact');
  const form = useForm('content/contact');
  if (form.done) return <p className="done" role="status">{t('sent')}</p>;
  return (
    <form className="form" onSubmit={form.submit}>
      <Input name="name" label={t('name')} autoComplete="name" required minLength={2} maxLength={80} error={form.fields.name} />
      <Field label={t('channel')}>{(props) => <select name="channel" {...props}><option value="email">{t('email')}</option><option value="phone">{t('phone')}</option><option value="telegram">Telegram</option><option value="whatsapp">WhatsApp</option><option value="viber">Viber</option></select>}</Field>
      <Input name="contact" label={t('contact')} required minLength={5} maxLength={200} error={form.fields.contact} />
      <Area name="body" label={t('body')} required minLength={5} maxLength={3000} error={form.fields.body} />
      <Honeypot />{captcha}<Alert text={form.error} />
      <button className="button" disabled={form.pending}>{t('send')}</button>
    </form>
  );
}

export function CommentForm({ slug, captcha }: { slug: string; captcha: ReactNode }) {
  const t = useTranslations('blog');
  const form = useForm(`content/articles/${slug}/comments`);
  if (form.done) return <p className="done" role="status">{t('sent')}</p>;
  return (
    <form className="form" onSubmit={form.submit}>
      <Input name="name" label={t('name')} autoComplete="name" required minLength={2} maxLength={80} error={form.fields.name} />
      <Area name="body" label={t('text')} required minLength={3} maxLength={2000} error={form.fields.body} />
      <Honeypot />{captcha}<Alert text={form.error} />
      <button className="button" disabled={form.pending}>{t('send')}</button>
    </form>
  );
}

export function SubscribeForm({ captcha }: { captcha: ReactNode }) {
  const t = useTranslations('blog');
  const form = useForm('content/subscribe', { locale: useLocale() });
  return (
    <section className="subscribe">
      <div><h2>{t('subscribe')}</h2><p>{t('subscribeText')}</p></div>
      {form.done ? <p className="done" role="status">{t('subscribed')}</p> : (
        <form onSubmit={form.submit}>
          <Input name="email" type="email" label={t('email')} autoComplete="email" required error={form.fields.email} />
          <Honeypot />{captcha}<button className="button" disabled={form.pending}>{t('subscribeButton')}</button><Alert text={form.error} />
        </form>
      )}
    </section>
  );
}
