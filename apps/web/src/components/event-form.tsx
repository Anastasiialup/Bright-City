'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useRouter } from '@/i18n/navigation';
import { addDays, fromKyiv, imageSet, kyivDay, pick, toKyivInput } from '@/lib/format';
import { send, useSend } from '@/lib/send';
import { ACCESS, type Category, type City, type EventDraft, type L10n, type Seo } from '@/lib/types';
import { Area, Field, Input } from './fields';

const blank = (): L10n => ({ uk: '', en: '' });
type Draft = Omit<EventDraft, 'id' | 'code' | 'slug' | 'status' | 'taken' | 'rejectReason' | 'capacity' | 'price' | 'ageLimit' | 'tags' | 'ticketTypes' | 'maxPerOrder' | 'seriesAhead' | 'code'> & {
  slug: string; capacity: string; price: string; ageLimit: string; tags: string; maxPerOrder: string; ticketTypes: { id?: string; name: L10n; price: string; capacity: string }[]; every: '' | 'week' | 'two_weeks' | 'month'; count: string; series: boolean;
};

function initial(event?: EventDraft): Draft {
  if (event) return { ...event, startsAt: toKyivInput(event.startsAt), endsAt: toKyivInput(event.endsAt), capacity: event.capacity?.toString() ?? '', price: String(event.price), ageLimit: String(event.ageLimit), tags: event.tags.join(', '), maxPerOrder: String(event.maxPerOrder),
    ticketTypes: event.ticketTypes.map((type) => ({ id: type.id, name: type.name, price: String(type.price), capacity: type.capacity?.toString() ?? '' })), every: '', count: '4', series: false };
  const day = addDays(kyivDay(), 14);
  return {
    title: blank(), summary: blank(), description: blank(), terms: blank(), venue: blank(), address: blank(), imageAlt: blank(), program: [], speakers: [], recommended: [], seo: {},
    categoryId: '', startsAt: `${day}T18:00`, endsAt: `${day}T20:00`, format: 'offline', cityId: null, onlineUrl: '', language: 'uk', capacity: '50', price: '0', ageLimit: '0', tags: '', image: '',
    slug: '', gallery: [], videoUrl: '', shelter: 'unknown', shelterNote: blank(), accessibility: [], maxPerOrder: '5', ticketTypes: [], every: '', count: '4', series: false,
  };
}

export function ImageField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const t = useTranslations('form');
  const { pending, error, run } = useSend();
  return (
    <div className="stack">
      {/* eslint-disable-next-line @next/next/no-img-element -- попередній перегляд власного файлу */}
      {value && <img className="preview" src={imageSet(value).src} alt="" />}
      <Field label={t('upload')} hint={pending ? t('uploading') : t('posterHint')} error={error}>
        {(props) => <input {...props} type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const data = new FormData();
          data.append('file', file);
          void run(async () => onChange((await send<{ url: string }>('POST', 'uploads', data)).url));
        }} />}
      </Field>
      {value && <p><button type="button" className="link" onClick={() => onChange('')}>{t('remove')}</button></p>}
    </div>
  );
}

function GalleryUpload({ room, onAdd }: { room: number; onAdd: (url: string) => void }) {
  const t = useTranslations('form');
  const { pending, error, run } = useSend();
  return (
    <Field label={t('addPhoto')} hint={pending ? t('uploading') : t('galleryHint')} error={error}>
      {(props) => <input {...props} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(event) => {
        const input = event.target;
        const files = [...(input.files ?? [])].slice(0, room);
        void run(async () => { for (const file of files) { const data = new FormData(); data.append('file', file); onAdd((await send<{ url: string }>('POST', 'uploads', data)).url); } }).finally(() => { input.value = ''; });
      }} />}
    </Field>
  );
}

export function SeoFields({ seo, onChange, body }: { seo: Seo; onChange: (seo: Seo) => void; body?: boolean }) {
  const t = useTranslations('form');
  const ta = useTranslations('admin');
  const set = (locale: 'uk' | 'en', key: string, value: string) => onChange({ ...seo, [locale]: { ...seo[locale], [key]: value } });
  return (
    <div className="duo">
      {(['uk', 'en'] as const).map((l) => (
        <div className="stack" key={l}>
          <strong>{t(l)}</strong>
          <Input label={t('seoTitle')} value={seo[l]?.title ?? ''} maxLength={200} onChange={(e) => set(l, 'title', e.target.value)} />
          <Area label={t('seoDescription')} rows={3} value={seo[l]?.description ?? ''} maxLength={400} onChange={(e) => set(l, 'description', e.target.value)} />
          <Input label={t('seoH1')} value={seo[l]?.h1 ?? ''} maxLength={200} onChange={(e) => set(l, 'h1', e.target.value)} />
          {body && <Area label={ta('text')} hint={t('descriptionHint')} rows={14} value={seo[l]?.body ?? ''} onChange={(e) => set(l, 'body', e.target.value)} />}
        </div>
      ))}
    </div>
  );
}

type Props = { event?: EventDraft; categories: Category[]; cities: City[]; others: { id: string; title: L10n }[]; admin: boolean };

export function EventForm({ event, categories, cities, others, admin }: Props) {
  const t = useTranslations('form');
  const te = useTranslations('event');
  const tv = useTranslations('events');
  const locale = useLocale();
  const router = useRouter();
  const { pending, error, fields, run } = useSend();
  const [draft, setDraft] = useState(() => initial(event));
  const [notice, setNotice] = useState('');
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => { setNotice(''); setDraft((old) => ({ ...old, [key]: value })); };
  const editable = !event || ['draft', 'rejected'].includes(event.status);

  const save = (submit: boolean) => run(async () => {
    const body = {
      ...Object.fromEntries((['title', 'summary', 'description', 'terms', 'program', 'speakers', 'categoryId', 'format', 'cityId', 'venue', 'address', 'onlineUrl', 'language', 'image', 'imageAlt', 'recommended', 'gallery', 'videoUrl', 'shelter', 'shelterNote', 'accessibility'] as const).map((key) => [key, draft[key]])),
      startsAt: fromKyiv(draft.startsAt), endsAt: fromKyiv(draft.endsAt), capacity: draft.capacity ? Number(draft.capacity) : null, price: Number(draft.price || 0), ageLimit: Number(draft.ageLimit || 0),
      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean), submit, maxPerOrder: Number(draft.maxPerOrder || 1),
      ticketTypes: draft.ticketTypes.map((type) => ({ ...(type.id && { id: type.id }), name: type.name, price: Number(type.price || 0), capacity: type.capacity ? Number(type.capacity) : null })),
      ...(draft.slug && draft.slug !== event?.slug && { slug: draft.slug }), ...(!event && draft.every && { repeat: { every: draft.every, count: Number(draft.count) } }), ...(event && draft.series && { series: true }), ...(admin && { seo: draft.seo }),
    };
    if (event) {
      await send('PUT', `organizer/events/${event.id}`, body);
      if (submit) router.push('/organizer?sent=1'); else { setNotice(editable ? t('savedDraft') : t('savedChanges')); router.refresh(); }
    } else {
      const created = await send<{ id: string }>('POST', 'organizer/events', body);
      router.push(submit ? '/organizer?sent=1' : `/organizer/events/${created.id}/edit`);
    }
  });

  const pair = (key: 'title' | 'summary' | 'description' | 'terms' | 'venue' | 'address' | 'imageAlt' | 'shelterNote', label: string, options: { hint?: string; rows?: number; max: number; required?: boolean }) => (
    <div className="duo">
      {(['uk', 'en'] as const).map((l) => {
        const common = {
          label: `${label}, ${t(l).toLowerCase()}`, hint: l === 'uk' ? options.hint : undefined, error: fields[`${key}.${l}`], value: draft[key][l], lang: l, maxLength: options.max, required: options.required && l === 'uk',
          onChange: (e: { target: { value: string } }) => set(key, { ...draft[key], [l]: e.target.value }),
        };
        return options.rows ? <Area key={l} rows={options.rows} {...common} /> : <Input key={l} {...common} />;
      })}
    </div>
  );
  const plain = (key: 'maxPerOrder' | 'videoUrl' | 'slug' | 'count' | 'onlineUrl' | 'capacity' | 'price' | 'ageLimit' | 'tags' | 'startsAt' | 'endsAt', label: string, rest: React.ComponentProps<typeof Input> | object = {}) =>
    <Input label={label} value={draft[key]} error={fields[key]} onChange={(e) => set(key, e.target.value)} {...rest} />;

  return (
    <form className="editor" onSubmit={(e: FormEvent) => { e.preventDefault(); void save(editable); }}>
      {event?.status === 'rejected' && event.rejectReason && <p className="notice"><strong>{event.rejectReason}</strong></p>}
      <fieldset><legend>{t('basics')}</legend>
        <p className="hint">{t('enHint')}</p>
        {pair('title', t('title'), { hint: t('titleHint'), max: 120, required: true })}
        {pair('summary', t('summary'), { hint: t('summaryHint'), max: 300, rows: 2 })}
        {pair('description', t('description'), { hint: t('descriptionHint'), max: 20000, rows: 9 })}
        <div className="duo">
          <Field label={t('category')} error={fields.categoryId}>{(props) => (
            <select {...props} required value={draft.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              <option value="">{t('chooseCategory')}</option>
              {categories.filter((c) => !c.parentId).flatMap((root) => [
                <option key={root.id} value={root.id}>{pick(root.name, locale)}</option>,
                ...categories.filter((c) => c.parentId === root.id).map((c) => <option key={c.id} value={c.id}>{pick(root.name, locale)}: {pick(c.name, locale)}</option>),
              ])}
            </select>)}</Field>
          {plain('tags', t('tags'))}
        </div>
      </fieldset>

      <fieldset><legend>{t('when')}</legend>
        <div className="duo">{plain('startsAt', t('starts'), { type: 'datetime-local', required: true, hint: t('timezone') })}{plain('endsAt', t('ends'), { type: 'datetime-local', required: true })}</div>
        <Field label={t('format')}>{(props) => <select {...props} value={draft.format} onChange={(e) => set('format', e.target.value as 'online')}><option value="offline">{tv('offline')}</option><option value="online">{tv('online')}</option></select>}</Field>
        {draft.format === 'offline' ? <>
          <Field label={t('city')} hint={t('cityHint')} error={fields.cityId}>{(props) => (
            <select {...props} value={draft.cityId ?? ''} onChange={(e) => set('cityId', e.target.value || null)}>
              <option value="">{t('chooseCity')}</option>
              {[...cities].sort((a, b) => pick(a.name, locale).localeCompare(pick(b.name, locale), locale)).map((c) => <option key={c.id} value={c.id}>{pick(c.name, locale)}</option>)}
            </select>)}</Field>
          {pair('venue', t('venue'), { max: 300 })}{pair('address', t('address'), { max: 300 })}
          <Field label={t('shelter')} error={fields.shelter}>{(props) => <select {...props} value={draft.shelter} onChange={(e) => set('shelter', e.target.value as 'inside')}><option value="unknown">{t('shelterChoose')}</option>{(['inside', 'nearby', 'none'] as const).map((key) => <option key={key} value={key}>{te(`shelter.${key}`)}</option>)}</select>}</Field>
          {['inside', 'nearby'].includes(draft.shelter) && pair('shelterNote', t('shelterNote'), { max: 300 })}
          <fieldset className="checks"><legend>{t('access')}</legend>{ACCESS.map((key) => <label key={key}><input type="checkbox" checked={draft.accessibility.includes(key)} onChange={(e) => set('accessibility', e.target.checked ? [...draft.accessibility, key] : draft.accessibility.filter((old) => old !== key))} />{te(`access.${key}`)}</label>)}</fieldset></> : plain('onlineUrl', t('onlineUrl'), { type: 'url', placeholder: 'https://', hint: t('onlineUrlHint') })}
        {!event && <div className="duo">
          <Field label={t('repeat')} hint={draft.every ? t('repeatHint') : undefined}>{(props) => <select {...props} value={draft.every} onChange={(e) => set('every', e.target.value as 'week')}><option value="">{t('repeatNone')}</option><option value="week">{t('repeatWeek')}</option><option value="two_weeks">{t('repeatTwo')}</option><option value="month">{t('repeatMonth')}</option></select>}</Field>
          {draft.every && plain('count', t('repeatCount'), { type: 'number', min: 2, max: 26, required: true })}
        </div>}
      </fieldset>

      <fieldset><legend>{t('participation')}</legend>
        <div className="duo">
          {plain('capacity', t('capacity'), { type: 'number', min: 1, hint: t('capacityHint') })}{plain('price', t('price'), { type: 'number', min: 0, hint: draft.ticketTypes.length ? t('priceByTypes') : t('priceHint'), disabled: draft.ticketTypes.length > 0 })}
          {plain('maxPerOrder', t('maxPerOrder'), { type: 'number', min: 1, max: 20 })}
          {plain('ageLimit', t('age'), { type: 'number', min: 0, max: 21 })}
          <Field label={t('language')}>{(props) => <select {...props} value={draft.language} onChange={(e) => set('language', e.target.value as 'uk')}><option value="uk">{te('uk')}</option><option value="en">{te('en')}</option></select>}</Field>
        </div>
        <strong>{t('ticketTypes')}</strong>
        <p className="hint">{t('ticketTypesHint')}</p>
        {draft.ticketTypes.map((item, i) => {
          const update = (next: Partial<typeof item>) => set('ticketTypes', draft.ticketTypes.map((old, n) => (n === i ? { ...old, ...next } : old)));
          return (
            <div className="repeat" key={i} data-types>
              <Input label={`${t('typeName')}, ${t('uk').toLowerCase()}`} required maxLength={80} value={item.name.uk} error={fields[`ticketTypes.${i}.name.uk`]} onChange={(e) => update({ name: { ...item.name, uk: e.target.value } })} />
              <Input label={`${t('typeName')}, ${t('en').toLowerCase()}`} maxLength={80} value={item.name.en} onChange={(e) => update({ name: { ...item.name, en: e.target.value } })} />
              <Input label={t('price')} type="number" min={0} required value={item.price} error={fields[`ticketTypes.${i}.price`]} onChange={(e) => update({ price: e.target.value })} />
              <Input label={t('typeSeats')} type="number" min={1} value={item.capacity} error={fields[`ticketTypes.${i}.capacity`]} onChange={(e) => update({ capacity: e.target.value })} />
              <button type="button" className="link" onClick={() => set('ticketTypes', draft.ticketTypes.filter((_, n) => n !== i))}>{t('remove')}</button>
            </div>
          );
        })}
        {fields.ticketTypes && <p className="error">{fields.ticketTypes}</p>}
        {draft.ticketTypes.length < 10 && <p><button type="button" className="button button-line button-small" onClick={() => set('ticketTypes', [...draft.ticketTypes, { name: blank(), price: draft.price || '0', capacity: '' }])}>{t('addType')}</button></p>}
        {pair('terms', t('terms'), { max: 20000, rows: 4 })}
      </fieldset>

      <fieldset><legend>{t('poster')}</legend>
        <ImageField value={draft.image} onChange={(url) => set('image', url)} />
        {draft.image && pair('imageAlt', t('imageAlt'), { max: 300 })}
        <strong>{t('gallery')}</strong>
        {draft.gallery.length > 0 && <ul className="gallery-edit">{draft.gallery.map((photo, i) => (
          <li key={photo.url}>
            {/* eslint-disable-next-line @next/next/no-img-element -- попередній перегляд власного файлу */}
            <img src={imageSet(photo.url).src} alt="" />
            <Input label={t('imageAlt')} value={photo.alt.uk} maxLength={300} onChange={(e) => set('gallery', draft.gallery.map((old, n) => (n === i ? { ...old, alt: { ...old.alt, uk: e.target.value } } : old)))} />
            <button type="button" className="link" onClick={() => set('gallery', draft.gallery.filter((_, n) => n !== i))}>{t('remove')}</button>
          </li>))}</ul>}
        {draft.gallery.length < 8 && <GalleryUpload room={8 - draft.gallery.length} onAdd={(url) => { setNotice(''); setDraft((old) => ({ ...old, gallery: [...old.gallery, { url, alt: blank() }].slice(0, 8) })); }} />}
        {plain('videoUrl', t('video'), { type: 'url', placeholder: 'https://', hint: t('videoHint') })}
      </fieldset>

      <fieldset><legend>{t('program')}</legend>
        {draft.program.map((item, i) => {
          const update = (next: typeof item) => set('program', draft.program.map((old, n) => (n === i ? next : old)));
          return (
            <div className="repeat" key={i}>
              <Input label={t('time')} type="time" required value={item.time} error={fields[`program.${i}.time`]} onChange={(e) => update({ ...item, time: e.target.value })} />
              <Input label={`${t('what')}, ${t('uk').toLowerCase()}`} required value={item.text.uk} onChange={(e) => update({ ...item, text: { ...item.text, uk: e.target.value } })} />
              <Input label={`${t('what')}, ${t('en').toLowerCase()}`} value={item.text.en} onChange={(e) => update({ ...item, text: { ...item.text, en: e.target.value } })} />
              <button type="button" className="link" onClick={() => set('program', draft.program.filter((_, n) => n !== i))}>{t('remove')}</button>
            </div>
          );
        })}
        <p><button type="button" className="button button-line button-small" onClick={() => set('program', [...draft.program, { time: draft.startsAt.slice(11), text: blank() }])}>{t('addItem')}</button></p>
      </fieldset>

      <fieldset><legend>{t('speakers')}</legend>
        {draft.speakers.map((item, i) => {
          const update = (next: typeof item) => set('speakers', draft.speakers.map((old, n) => (n === i ? next : old)));
          return (
            <div className="repeat" key={i} data-wide>
              <Input label={t('speakerName')} required minLength={2} value={item.name} error={fields[`speakers.${i}.name`]} onChange={(e) => update({ ...item, name: e.target.value })} />
              <Input label={`${t('speakerRole')}, ${t('uk').toLowerCase()}`} value={item.role.uk} onChange={(e) => update({ ...item, role: { ...item.role, uk: e.target.value } })} />
              <Input label={`${t('speakerRole')}, ${t('en').toLowerCase()}`} value={item.role.en} onChange={(e) => update({ ...item, role: { ...item.role, en: e.target.value } })} />
              <button type="button" className="link" onClick={() => set('speakers', draft.speakers.filter((_, n) => n !== i))}>{t('remove')}</button>
            </div>
          );
        })}
        <p><button type="button" className="button button-line button-small" onClick={() => set('speakers', [...draft.speakers, { name: '', role: blank() }])}>{t('addSpeaker')}</button></p>
      </fieldset>

      {others.length > 0 && (
        <fieldset><legend>{t('recommended')}</legend>
          <div className="checks">{others.map((other) => (
            <label key={other.id}><input type="checkbox" checked={draft.recommended.includes(other.id)} disabled={!draft.recommended.includes(other.id) && draft.recommended.length >= 6}
              onChange={(e) => set('recommended', e.target.checked ? [...draft.recommended, other.id] : draft.recommended.filter((id) => id !== other.id))} />{pick(other.title, locale)}</label>
          ))}</div>
        </fieldset>
      )}
      <fieldset><legend>{t('slug')}</legend>{plain('slug', t('slug'), { hint: t('slugHint'), pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxLength: 90, autoComplete: 'off' })}</fieldset>
      {admin && <fieldset><legend>{t('seo')}</legend><SeoFields seo={draft.seo} onChange={(seo) => set('seo', seo)} /></fieldset>}

      <div className="editor-foot">
        {event && event.seriesAhead > 0 && <label className="foot-check"><input type="checkbox" checked={draft.series} onChange={(e) => set('series', e.target.checked)} />{t('applySeries', { count: event.seriesAhead })}</label>}
        {editable ? <>
          <button className="button" disabled={pending}>{t('submit')}</button>
          <button type="button" className="button button-line" disabled={pending} onClick={() => save(false)}>{t('saveDraft')}</button>
        </> : <button className="button" disabled={pending}>{t('save')}</button>}
        {error && <span className="error" role="alert">{error}</span>}
        {notice && <span className="done" role="status">{notice}</span>}
      </div>
    </form>
  );
}
