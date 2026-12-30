'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { pick } from '@/lib/format';
import { send, useSend } from '@/lib/send';
import type { Article, Category, City, L10n, Seo, Settings } from '@/lib/types';
import { ImageField, SeoFields } from './event-form';
import { Area, Field, Input, values } from './fields';

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const Alert = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);

/** Кнопка з одним запитом до API та оновленням таблиці після нього. */
export function Act({ method = 'POST', path, body, children, className = 'link' }: { method?: Method; path: string; body?: object; children: ReactNode; className?: string }) {
  const router = useRouter();
  const { pending, error, run } = useSend();
  return <><button className={className} disabled={pending} onClick={() => run(async () => { await send(method, `admin/${path}`, body); router.refresh(); })}>{children}</button><Alert text={error} /></>;
}

export function RejectForm({ id }: { id: string }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const body = values(e.currentTarget); void run(async () => { await send('POST', `admin/events/${id}/reject`, body); router.refresh(); }); };
  return <details><summary>{t('reject')}</summary><form className="form" onSubmit={submit}><Area name="reason" label={t('rejectReason')} rows={3} required minLength={5} maxLength={1000} error={fields.reason} /><Alert text={error} /><button className="button button-danger button-small" disabled={pending}>{t('reject')}</button></form></details>;
}

export function RoleSelect({ id, role, disabled }: { id: string; role: string; disabled: boolean }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const { pending, error, run } = useSend();
  return <div className="field"><select aria-label={t('role')} value={role} disabled={disabled || pending} onChange={(e) => { const next = e.target.value; void run(async () => { await send('PATCH', `admin/users/${id}/role`, { role: next }); router.refresh(); }); }}>{(['user', 'organizer', 'admin'] as const).map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}</select><Alert text={error} /></div>;
}

export function CategoryForm({ category, roots }: { category?: Category; roots: Category[] }) {
  const t = useTranslations('admin');
  const tf = useTranslations('form');
  const locale = useLocale();
  const router = useRouter();
  const [seo, setSeo] = useState<Seo>(category?.seo ?? {});
  const { pending, error, fields, run } = useSend();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = values(form);
    void run(async () => {
      await send(category ? 'PUT' : 'POST', `admin/categories${category ? `/${category.id}` : ''}`, { name: { uk: v.uk, en: v.en }, slug: v.slug, parentId: v.parentId || null, position: Number(v.position || 0), seo });
      if (!category) form.reset();
      router.refresh();
    });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <div className="duo">
        <Input name="uk" label={`${t('name')}, ${tf('uk').toLowerCase()}`} defaultValue={category?.name.uk} required error={fields['name.uk']} />
        <Input name="en" label={`${t('name')}, ${tf('en').toLowerCase()}`} defaultValue={category?.name.en} required error={fields['name.en']} />
        <Input name="slug" label={t('slug')} defaultValue={category?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" error={fields.slug} />
        <Input name="position" type="number" min={0} label={t('position')} defaultValue={category?.position ?? 0} error={fields.position} />
        <Field label={t('parent')} error={fields.parentId}>{(props) => <select name="parentId" defaultValue={category?.parentId ?? ''} {...props}><option value="">{t('noParent')}</option>{roots.filter((r) => r.id !== category?.id).map((r) => <option key={r.id} value={r.id}>{pick(r.name, locale)}</option>)}</select>}</Field>
      </div>
      {category && <details><summary>{tf('seo')}</summary><SeoFields seo={seo} onChange={setSeo} body /></details>}
      <Alert text={error} />
      <div className="actions"><button className="button button-small" disabled={pending}>{category ? t('save') : t('add')}</button>{category && <Act method="DELETE" path={`categories/${category.id}`}>{t('delete')}</Act>}</div>
    </form>
  );
}

export function CityForm({ city }: { city?: City }) {
  const t = useTranslations('admin');
  const tf = useTranslations('form');
  const router = useRouter();
  const [seo, setSeo] = useState<Seo>(city?.seo ?? {});
  const { pending, error, fields, run } = useSend();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = values(form);
    void run(async () => {
      await send(city ? 'PUT' : 'POST', `admin/cities${city ? `/${city.id}` : ''}`, { name: { uk: v.uk, en: v.en }, locative: { uk: v.whereUk, en: v.whereEn }, slug: v.slug, position: Number(v.position || 0), seo });
      if (!city) form.reset();
      router.refresh();
    });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <div className="duo">
        <Input name="uk" label={`${t('name')}, ${tf('uk').toLowerCase()}`} defaultValue={city?.name.uk} required error={fields['name.uk']} />
        <Input name="en" label={`${t('name')}, ${tf('en').toLowerCase()}`} defaultValue={city?.name.en} required error={fields['name.en']} />
        <Input name="whereUk" label={`${t('locative')}, ${tf('uk').toLowerCase()}`} defaultValue={city?.locative.uk} required error={fields['locative.uk']} />
        <Input name="whereEn" label={`${t('locative')}, ${tf('en').toLowerCase()}`} defaultValue={city?.locative.en} required error={fields['locative.en']} />
        <Input name="slug" label={t('slug')} defaultValue={city?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" error={fields.slug} />
        <Input name="position" type="number" min={0} label={t('position')} defaultValue={city?.position ?? 0} error={fields.position} />
      </div>
      {city && <details><summary>{tf('seo')}</summary><SeoFields seo={seo} onChange={setSeo} body /></details>}
      <Alert text={error} />
      <div className="actions"><button className="button button-small" disabled={pending}>{city ? t('save') : t('addCity')}</button>{city && <Act method="DELETE" path={`cities/${city.id}`}>{t('delete')}</Act>}</div>
    </form>
  );
}

const blank = (): L10n => ({ uk: '', en: '' });
export function ArticleForm({ article, categories }: { article?: Article; categories: Category[] }) {
  const t = useTranslations('admin');
  const tf = useTranslations('form');
  const locale = useLocale();
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  const [saved, setSaved] = useState(false);
  const [a, setA] = useState({ title: article?.title ?? blank(), excerpt: article?.excerpt ?? blank(), body: article?.body ?? blank(), author: article?.author ?? '', image: article?.image ?? '', imageAlt: article?.imageAlt ?? blank(), categoryId: article?.categoryId ?? null, published: article?.published ?? false, slug: article?.slug ?? '', seo: article?.seo ?? {} });
  const set = (patch: Partial<typeof a>) => { setSaved(false); setA({ ...a, ...patch }); };
  const pair = (key: 'title' | 'excerpt' | 'body' | 'imageAlt', label: string, rows: number, max: number, required = false) => (
    <div className="duo">{(['uk', 'en'] as const).map((l) => {
      const common = { label: `${label}, ${tf(l).toLowerCase()}`, value: a[key][l], lang: l, maxLength: max, required: required && l === 'uk', error: fields[`${key}.${l}`], onChange: (e: { target: { value: string } }) => set({ [key]: { ...a[key], [l]: e.target.value } }) };
      return rows ? <Area key={l} rows={rows} hint={key === 'body' && l === 'uk' ? tf('descriptionHint') : undefined} {...common} /> : <Input key={l} {...common} />;
    })}</div>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const row = await send<{ id: string }>(article ? 'PUT' : 'POST', `admin/articles${article ? `/${article.id}` : ''}`, { ...a, slug: a.slug || undefined });
      setSaved(true);
      if (article) router.refresh(); else router.push(`/admin/articles?id=${row.id}`);
    });
  };
  return (
    <form className="editor" onSubmit={submit}>
      <div className="stack">
        {pair('title', t('name'), 0, 120, true)}{pair('excerpt', t('excerpt'), 3, 300)}{pair('body', t('text'), 16, 20000)}
        <div className="duo">
          <Input label={t('author')} value={a.author} maxLength={120} onChange={(e) => set({ author: e.target.value })} />
          <Field label={tf('category')}>{(props) => <select {...props} value={a.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value || null })}><option value="">{t('noParent')}</option>{categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name, locale)}</option>)}</select>}</Field>
        </div>
        <Input label={tf('slug')} hint={tf('slugHint')} value={a.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={90} error={fields.slug} onChange={(e) => set({ slug: e.target.value })} />
        <ImageField value={a.image} onChange={(image) => set({ image })} />
        {a.image && pair('imageAlt', tf('imageAlt'), 0, 300)}
        <details><summary>{tf('seo')}</summary><SeoFields seo={a.seo} onChange={(seo) => set({ seo })} /></details>
        <div className="checks"><label><input type="checkbox" checked={a.published} onChange={(e) => set({ published: e.target.checked })} />{t('published')}</label></div>
      </div>
      <div className="editor-foot"><button className="button" disabled={pending}>{t('save')}</button>{saved && <span className="done" role="status">{t('saved')}</span>}<Alert text={error} /></div>
    </form>
  );
}

export function PageForm({ name, content }: { name: string; content: Seo }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const [seo, setSeo] = useState(content);
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useSend();
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { await send('PUT', `admin/pages/${name}`, { content: seo }); setSaved(true); router.refresh(); }); }}>
      <SeoFields seo={seo} onChange={(next) => { setSaved(false); setSeo(next); }} body />
      <Alert text={error} />
      <div className="actions"><button className="button button-small" disabled={pending}>{t('save')}</button>{saved && <span className="done" role="status">{t('saved')}</span>}</div>
    </form>
  );
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const t = useTranslations('admin');
  const tc = useTranslations('contact');
  const tf = useTranslations('form');
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { pending, error, fields, run } = useSend();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setSaved(false);
    const { addressUk, addressEn, hoursUk, hoursEn, ...rest } = values(e.currentTarget);
    void run(async () => { await send('PUT', 'admin/settings', { ...rest, address: { uk: addressUk, en: addressEn }, hours: { uk: hoursUk, en: hoursEn } }); setSaved(true); router.refresh(); });
  };
  return (
    <form className="editor" onSubmit={submit}>
      <div className="duo">
        <Input name="phone" type="tel" label={tc('phone')} defaultValue={settings.phone} error={fields.phone} />
        <Input name="email" type="email" label={tc('email')} defaultValue={settings.email} error={fields.email} />
        <Input name="addressUk" label={`${tc('address')}, ${tf('uk').toLowerCase()}`} defaultValue={settings.address?.uk} />
        <Input name="addressEn" label={`${tc('address')}, ${tf('en').toLowerCase()}`} defaultValue={settings.address?.en} />
        <Input name="hoursUk" label={`${tc('hours')}, ${tf('uk').toLowerCase()}`} defaultValue={settings.hours?.uk} />
        <Input name="hoursEn" label={`${tc('hours')}, ${tf('en').toLowerCase()}`} defaultValue={settings.hours?.en} />
        <Input name="openingHours" label={t('openingHours')} defaultValue={settings.openingHours} />
        {(['facebook', 'instagram', 'youtube', 'telegram'] as const).map((key) => <Input key={key} name={key} type="url" label={key[0].toUpperCase() + key.slice(1)} placeholder="https://" defaultValue={settings[key]} error={fields[key]} />)}
      </div>
      <Alert text={error} />
      <div className="actions"><button className="button" disabled={pending}>{t('save')}</button>{saved && <span className="done" role="status">{t('saved')}</span>}</div>
    </form>
  );
}

type Letter = { id: string; subject: L10n; body: L10n };
export function NewsletterForm({ letter, subscribers }: { letter?: Letter; subscribers: number }) {
  const t = useTranslations('admin');
  const tf = useTranslations('form');
  const router = useRouter();
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  const { pending, error, fields, run } = useSend();
  const save = async (form: HTMLFormElement) => {
    const v = values(form);
    return send<Letter>(letter ? 'PUT' : 'POST', `admin/newsletters${letter ? `/${letter.id}` : ''}`, { subject: { uk: v.subjectUk, en: v.subjectEn }, body: { uk: v.bodyUk, en: v.bodyEn } });
  };
  // Спершу зберігаємо: інакше надіслався б попередній текст
  const then = (form: HTMLFormElement | null, action: 'test' | 'send') => { if (form?.reportValidity()) void run(async () => { await save(form); await send('POST', `admin/newsletters/${letter!.id}/${action}`); setAsking(false); if (action === 'test') setNote(t('testSent')); else router.refresh(); }); };
  return (
    <form className="stack" onChange={() => setNote('')} onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void run(async () => { await save(form); setNote(t('saved')); router.refresh(); }); }}>
      <div className="duo">{(['uk', 'en'] as const).map((l) => (
        <div className="stack" key={l}>
          <Input name={l === 'uk' ? 'subjectUk' : 'subjectEn'} lang={l} label={`${t('subject')}, ${tf(l).toLowerCase()}`} defaultValue={letter?.subject[l]} maxLength={150} required={l === 'uk'} minLength={3} error={fields[`subject.${l}`]} />
          <Area name={l === 'uk' ? 'bodyUk' : 'bodyEn'} lang={l} label={`${t('body')}, ${tf(l).toLowerCase()}`} defaultValue={letter?.body[l]} rows={10} maxLength={20000} required={l === 'uk'} error={fields[`body.${l}`]} />
        </div>))}</div>
      <Alert text={error} />
      <div className="actions"><button className="button button-small" disabled={pending}>{t('save')}</button>
        {letter && <><button type="button" className="button button-line button-small" disabled={pending} onClick={(e) => then(e.currentTarget.form, 'test')}>{t('test')}</button><button type="button" className="link" disabled={pending || !subscribers} onClick={() => setAsking(true)}>{t('sendAll')}</button></>}
        {note && <span className="done" role="status">{note}</span>}</div>
      {asking && <div className="ask"><p>{t('sendSure')}</p><button type="button" className="button button-danger" disabled={pending} onClick={(e) => then(e.currentTarget.form, 'send')}>{t('sendYes')}</button></div>}
    </form>
  );
}

type Copy = Record<'uk' | 'en', { subject: string; body: string; button: string }>;
export function TemplateForm({ name, vars, changed, content }: { name: string; vars: string[]; changed: boolean; content: Copy }) {
  const t = useTranslations('admin');
  const tf = useTranslations('form');
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = values(e.currentTarget);
    const copy = (l: string) => ({ subject: v[`${l}.subject`], body: v[`${l}.body`], button: v[`${l}.button`] });
    void run(async () => { await send('PUT', `admin/templates/${name}`, { uk: copy('uk'), en: copy('en') }); router.refresh(); });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <p className="hint">{t('vars')}: {vars.map((key) => <code key={key}>{`{{${key}}} `}</code>)}</p>
      <div className="duo">{(['uk', 'en'] as const).map((l) => (
        <div className="stack" key={l}><strong>{tf(l)}</strong>
          <Input name={`${l}.subject`} lang={l} label={t('subject')} defaultValue={content[l].subject} required minLength={3} maxLength={200} error={fields[`${l}.subject`]} />
          <Area name={`${l}.body`} lang={l} label={t('body')} defaultValue={content[l].body} rows={10} required minLength={3} maxLength={5000} error={fields[`${l}.body`]} />
          <Input name={`${l}.button`} lang={l} label={t('button')} defaultValue={content[l].button} maxLength={60} error={fields[`${l}.button`]} />
        </div>))}</div>
      <Alert text={error} />
      <div className="actions"><button className="button button-small" disabled={pending}>{t('save')}</button>{changed && <Act method="DELETE" path={`templates/${name}`}>{t('resetTpl')}</Act>}</div>
    </form>
  );
}
