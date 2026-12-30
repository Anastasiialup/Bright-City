import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LogoutButton } from '@/components/account-client';
import { Act, ArticleForm, CategoryForm, CityForm, PageForm, RejectForm, NewsletterForm, RoleSelect, SettingsForm, TemplateForm } from '@/components/admin-client';
import type { Search } from '@/components/catalog';
import { RichText } from '@/components/rich-text';
import { Price } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api, mine, requireMe } from '@/lib/api';
import { dateTime, dayMonth, imageSet, pick } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { Article, EventStatus, L10n } from '@/lib/types';

export const generateMetadata = () => privateMetadata('admin', 'title');
const TABS = ['overview', 'analytics', 'events', 'promotions', 'users', 'cities', 'categories', 'articles', 'comments', 'newsletter', 'templates', 'messages', 'pages', 'settings', 'health', 'audit'] as const;
const FILTERS = ['pending', 'edited', 'published', 'rejected', 'cancelled', 'draft', 'all'] as const;
const PAGES = ['home', 'events', 'blog', 'about', 'contacts', 'payment', 'privacy', 'terms'] as const;
const STATS = ['pending', 'edited', 'newMessages', 'newComments', 'upcoming', 'confirmed', 'attended', 'totalUsers', 'newUsers', 'organizers', 'subscribers'] as const;

export default async function Admin({ params, searchParams }: { params: Promise<{ tab?: string[] }>; searchParams: Promise<Search> }) {
  const slug = (await params).tab ?? [];
  const me = await requireMe(`/admin${slug.length ? `/${slug.join('/')}` : ''}`);
  const tab = slug.length ? TABS.find((name) => name === slug[0] && slug.length === 1) : 'overview';
  if (me.role !== 'admin' || !tab) notFound();
  const [t, search] = await Promise.all([getTranslations('admin'), searchParams]);
  const one = (key: string) => (typeof search[key] === 'string' ? search[key] : undefined);
  const panels: Record<typeof tab, () => Promise<ReactNode>> = {
    overview: Overview, analytics: () => Analytics(one('days')), promotions: Promotions, newsletter: Newsletter, templates: Templates, health: Health, events: () => Events(one('status'), one('q')), users: () => Users(me.id, one('q')), cities: Cities, categories: Categories, articles: () => Articles(one('id')),
    comments: Comments, messages: Messages, pages: Pages, settings: async () => <SettingsForm settings={await api.settings()} />, audit: Audit,
  };
  return (
    <>
      <div className="page-head"><h1>{t('title')}</h1><div className="actions"><Link prefetch={false} href="/organizer">{(await getTranslations('org'))('title')}</Link><LogoutButton /></div></div>
      <nav className="tabs">{TABS.map((name) => name === tab ? <Link prefetch={false} key={name} href={name === 'overview' ? '/admin' : `/admin/${name}`} aria-current="page">{t(`tabs.${name}`)}</Link> : <Link prefetch={false} key={name} href={name === 'overview' ? '/admin' : `/admin/${name}`}>{t(`tabs.${name}`)}</Link>)}</nav>
      {!me.totp && <p className="notice" style={{ margin: '0 0 1.5rem' }}>{t('twoStepWarn')} <Link prefetch={false} href="/account?tab=profile">{t('twoStepLink')}</Link></p>}
      {await panels[tab]()}
    </>
  );
}

async function Overview() {
  const [t, locale, s] = await Promise.all([getTranslations('admin'), getLocale(), mine<Record<(typeof STATS)[number], number> & { daily: { day: string; n: number }[]; top: { slug: string; title: L10n; views: number; taken: number }[] }>('admin/stats')]);
  if (!s) return null;
  const max = Math.max(1, ...s.daily.map((d) => d.n));
  const links: Partial<Record<(typeof STATS)[number], string>> = { pending: '/admin/events', edited: '/admin/events?status=edited', newMessages: '/admin/messages', newComments: '/admin/comments', totalUsers: '/admin/users' };
  return (
    <>
      <dl className="stat">{STATS.map((key) => <div key={key}><dt>{links[key] ? <Link prefetch={false} href={links[key]}>{t(`stats.${key}`)}</Link> : t(`stats.${key}`)}</dt><dd>{s[key]}</dd></div>)}</dl>
      <section className="section">
        <h2>{t('daily')}</h2>
        <svg className="spark" viewBox="0 0 600 100" preserveAspectRatio="none" role="img" aria-label={`${t('daily')}: ${s.daily.reduce((sum, d) => sum + d.n, 0)}`}>{s.daily.map((d, i) => <rect key={d.day} x={i * 20 + 1} width="18" y={100 - (d.n / max) * 100} height={(d.n / max) * 100}><title>{`${dayMonth(`${d.day}T12:00:00Z`, locale)}: ${d.n}`}</title></rect>)}</svg>
        <div className="section-head"><span>{dayMonth(`${s.daily[0].day}T12:00:00Z`, locale)}</span><span>{dayMonth(`${s.daily.at(-1)!.day}T12:00:00Z`, locale)}</span></div>
        <details><summary>{t('details')}</summary><table><thead><tr><th>{t('day')}</th><th className="num">{t('count')}</th></tr></thead><tbody>{s.daily.map((d) => <tr key={d.day}><td>{dayMonth(`${d.day}T12:00:00Z`, locale)}</td><td className="num">{d.n}</td></tr>)}</tbody></table></details>
      </section>
      <section className="section"><h2>{t('top')}</h2><table><tbody>{s.top.map((e) => <tr key={e.slug}><td><Link prefetch={false} href={`/events/${e.slug}`}>{pick(e.title, locale)}</Link></td><td className="num">{e.taken}</td></tr>)}</tbody></table></section>
    </>
  );
}

type Row = { id: string; code: number; slug: string; status: EventStatus; title: L10n; summary: L10n; description: L10n; startsAt: string; city: L10n | null; address: L10n; onlineUrl: string; format: 'online' | 'offline'; price: number; capacity: number | null; taken: number; featured: boolean; seriesDates: number; image: string; videoUrl: string; editedAfterReview: boolean; rejectReason: string; organizer: { name: string; slug: string } };
async function Events(rawStatus?: string, q = '') {
  const status = FILTERS.find((name) => name === rawStatus) ?? 'pending';
  const [t, to, te, locale, rows] = await Promise.all([getTranslations('admin'), getTranslations('org'), getTranslations('events'), getLocale(), mine<Row[]>(`admin/events?${new URLSearchParams({ status, q })}`)]);
  return (
    <>
      <nav className="actions">{FILTERS.map((name) => <Link prefetch={false} key={name} href={{ pathname: '/admin/events', query: { status: name } }} aria-current={name === status ? 'page' : undefined} style={name === status ? { fontWeight: 700, color: 'inherit' } : undefined}>{t(`filter.${name}`)}</Link>)}</nav>
      {!rows?.length && <p className="section">{t('nothing')}</p>}
      {rows?.map((e) => (
        <article className="review" key={e.id}>
          <h2>{pick(e.title, locale)}</h2>
          <p><span className={`state state-${e.status}`}>{to(`status.${e.status}`)}</span> {dateTime(e.startsAt, locale)}, {e.format === 'online' ? te('online') : [e.address.uk, e.city?.uk].filter(Boolean).join(', ')}, <Price price={e.price} />. {e.organizer.name}</p>
          {e.seriesDates > 1 && <p className="hint">{t('seriesDates', { count: e.seriesDates })}</p>}
          <p>{pick(e.summary, locale)}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- розміри підготував API */}
          {e.image && <img className="preview" src={imageSet(e.image).src} alt="" loading="lazy" />}
          {e.videoUrl && <p><a href={e.videoUrl} target="_blank" rel="noopener noreferrer">{e.videoUrl}</a></p>}
          {e.onlineUrl && <p><code>{e.onlineUrl}</code></p>}
          {e.rejectReason && <p><strong>{to('reason')}:</strong> {e.rejectReason}</p>}
          <details><summary>{t('details')}</summary><RichText text={e.description.uk} top={3} />{e.description.en && <><hr /><RichText text={e.description.en} top={3} /></>}</details>
          <div className="actions">
            {['pending', 'rejected'].includes(e.status) && <Act path={`events/${e.id}/approve`} className="button button-small">{t('approve')}</Act>}
            {e.status === 'published' && e.editedAfterReview && <Act path={`events/${e.id}/approve`} className="button button-small">{t('approveEdit')}</Act>}
            {e.status === 'published' && <><Act method="PATCH" path={`events/${e.id}/featured`} body={{ value: !e.featured }}>{e.featured ? t('unfeature') : t('feature')}</Act><Link prefetch={false} href={`/events/${e.slug}`}>{to('view')}</Link></>}
            <Link prefetch={false} href={`/organizer/events/${e.id}/edit`}>{to('edit')}</Link><Link prefetch={false} href={`/organizer/events/${e.id}`}>{to('participants')}</Link>
          </div>
          {['pending', 'published'].includes(e.status) && <RejectForm id={e.id} />}
        </article>
      ))}
    </>
  );
}

async function Users(meId: string, q = '') {
  const [t, locale, rows] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ id: string; name: string; email: string; role: 'user'; totp: boolean; blockedAt: string | null; emailVerifiedAt: string | null; createdAt: string }[]>(`admin/users?${new URLSearchParams({ q })}`)]);
  return (
    <>
      <form className="actions" style={{ marginBottom: '1.5rem' }}><label className="field"><span>{t('search')}</span><input type="search" name="q" defaultValue={q} /></label><button className="button button-line" style={{ alignSelf: 'end' }}>{t('find')}</button></form>
      <div className="scroll"><table>
        <thead><tr><th>{t('user')}</th><th>{t('role')}</th><th>{t('joined')}</th><th>{t('actions')}</th></tr></thead>
        <tbody>{rows?.map((u) => (
          <tr key={u.id}>
            <td><strong>{u.name}</strong> {u.blockedAt && <span className="state state-cancelled">{t('blocked')}</span>}<br />{u.email}{!u.emailVerifiedAt && <span className="hint"> ({t('unverified')})</span>}{u.totp && <span className="hint"> ({t('twoStep')})</span>}</td>
            <td><RoleSelect id={u.id} role={u.role} disabled={u.id === meId} /></td><td>{dateTime(u.createdAt, locale)}</td>
            <td>{u.id !== meId && <Act method="PATCH" path={`users/${u.id}/blocked`} body={{ value: !u.blockedAt }}>{u.blockedAt ? t('unblock') : t('block')}</Act>}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

async function Cities() {
  const [t, locale, all] = await Promise.all([getTranslations('admin'), getLocale(), api.cities()]);
  return (
    <>
      {all.map((c) => <details className="review" key={c.id}><summary>{pick(c.name, locale)} ({c.total})</summary><CityForm key={JSON.stringify(c)} city={c} /></details>)}
      <section className="section"><h2>{t('addCity')}</h2><CityForm /></section>
    </>
  );
}

async function Categories() {
  const [t, locale, all] = await Promise.all([getTranslations('admin'), getLocale(), api.categories()]);
  const roots = all.filter((c) => !c.parentId);
  return (
    <>
      {roots.flatMap((root) => [root, ...all.filter((c) => c.parentId === root.id)]).map((c) => (
        <details className="review" key={c.id} style={c.parentId ? { marginLeft: '2rem' } : undefined}><summary>{pick(c.name, locale)} ({c.total})</summary><CategoryForm key={JSON.stringify(c)} category={c} roots={roots} /></details>
      ))}
      <section className="section"><h2>{t('add')}</h2><CategoryForm roots={roots} /></section>
    </>
  );
}

async function Articles(id?: string) {
  const [t, locale, categories] = await Promise.all([getTranslations('admin'), getLocale(), api.categories()]);
  if (id) {
    const article = id === 'new' ? undefined : (await mine<Article>(`admin/articles/${encodeURIComponent(id)}`)) ?? notFound();
    return <><p><Link prefetch={false} href="/admin/articles">{t('tabs.articles')}</Link></p><ArticleForm key={id} article={article} categories={categories} /></>;
  }
  const rows = await mine<{ id: string; slug: string; title: L10n; published: boolean }[]>('admin/articles');
  return (
    <>
      <p style={{ marginBottom: '1.5rem' }}><Link prefetch={false} className="button" href="/admin/articles?id=new">{t('newArticle')}</Link></p>
      <table><thead><tr><th>{t('article')}</th><th>{t('details')}</th></tr></thead><tbody>{rows?.map((a) => <tr key={a.id}><td><Link prefetch={false} href={`/admin/articles?id=${a.id}`}>{pick(a.title, locale)}</Link></td><td><span className={`state ${a.published ? 'state-published' : ''}`}>{a.published ? t('live') : t('hidden')}</span></td></tr>)}</tbody></table>
    </>
  );
}

async function Comments() {
  const [t, locale, rows] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ id: string; name: string; body: string; createdAt: string; article: { slug: string; title: L10n } }[]>('admin/comments')]);
  if (!rows?.length) return <p>{t('nothing')}</p>;
  return <>{rows.map((c) => <article className="review" key={c.id}><p><strong>{c.name}</strong>, {dateTime(c.createdAt, locale)}, <Link prefetch={false} href={`/blog/${c.article.slug}`}>{pick(c.article.title, locale)}</Link></p><p style={{ whiteSpace: 'pre-line' }}>{c.body}</p><div className="actions"><Act path={`comments/${c.id}/approve`} className="button button-small">{t('approveComment')}</Act><Act method="DELETE" path={`comments/${c.id}`}>{t('delete')}</Act></div></article>)}</>;
}

async function Messages() {
  const [t, locale, rows] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ id: string; name: string; contact: string; channel: string; body: string; handledAt: string | null; createdAt: string }[]>('admin/messages')]);
  if (!rows?.length) return <p>{t('nothing')}</p>;
  return <>{rows.map((m) => <article className="review" key={m.id}><p><strong>{m.name}</strong>, {dateTime(m.createdAt, locale)}. {m.channel}: {m.contact}</p><p style={{ whiteSpace: 'pre-line' }}>{m.body}</p>{m.handledAt ? <span className="state">{t('handled')}</span> : <Act path={`messages/${m.id}/handled`} className="button button-line button-small">{t('markHandled')}</Act>}</article>)}</>;
}

async function Pages() {
  const [t, pages] = await Promise.all([getTranslations('admin'), api.pages()]);
  return <>{PAGES.map((key) => <details className="review" key={key}><summary>{t(`pageNames.${key}`)}</summary><PageForm name={key} content={pages[key] ?? {}} /></details>)}</>;
}

async function Audit() {
  const [t, locale, rows] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ id: number; action: string; details: Record<string, unknown>; createdAt: string; actor: string | null }[]>('admin/audit')]);
  return <div className="scroll"><table><thead><tr><th>{t('when')}</th><th>{t('who')}</th><th>{t('action')}</th><th>{t('details')}</th></tr></thead><tbody>{rows?.map((r) => <tr key={r.id}><td>{dateTime(r.createdAt, locale)}</td><td>{r.actor}</td><td>{r.action}</td><td>{Object.entries(r.details).map(([k, v]) => `${k}: ${v}`).join(', ')}</td></tr>)}</tbody></table></div>;
}

async function Analytics(raw?: string) {
  const days = [7, 30, 90].find((n) => String(n) === raw) ?? 30;
  const [t, locale, data] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ visits: number; funnel: { name: 'event_view'; total: number }[]; daily: { day: string; visits: number; registered: number }[]; sources: { key: 'direct'; total: number }[] }>(`admin/analytics?days=${days}`)]);
  if (!data) return null;
  const switcher = <nav className="actions">{[7, 30, 90].map((n) => <Link prefetch={false} key={n} href={{ pathname: '/admin/analytics', query: { days: n } }} aria-current={n === days ? 'page' : undefined} style={n === days ? { fontWeight: 700, color: 'inherit' } : undefined}>{t('daysN', { days: n })}</Link>)}</nav>;
  const first = data.funnel[0].total;
  const peak = Math.max(1, ...data.funnel.map((step) => step.total));
  const day = (value: string) => dayMonth(`${value}T12:00:00Z`, locale);
  const chart = (key: 'visits' | 'registered', label: string) => {
    const max = Math.max(1, ...data.daily.map((row) => row[key]));
    return (
      <figure className="chart"><figcaption><strong>{label}</strong> <span className="hint">{t('maxDay', { count: max })}</span></figcaption>
        <svg className="spark" viewBox={`0 0 ${data.daily.length * 20} 100`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${data.daily.reduce((sum, row) => sum + row[key], 0)}`}>{data.daily.map((row, i) => <g key={row.day}><rect x={i * 20} width="20" height="100" fill="transparent" /><rect x={i * 20 + 1} width="18" y={100 - (row[key] / max) * 100} height={(row[key] / max) * 100} /><title>{`${day(row.day)}: ${row[key]}`}</title></g>)}</svg>
        <div className="section-head"><span>{day(data.daily[0].day)}</span><span>{day(data.daily.at(-1)!.day)}</span></div>
      </figure>
    );
  };
  const total = Math.max(1, data.sources.reduce((sum, row) => sum + row.total, 0));
  return (
    <>
      {switcher}
      {data.visits + peak <= 1 ? <p className="section">{t('noData')}</p> : <>
        <section className="section"><h2>{t('funnel')}</h2><p className="lead">{t('funnelText')}</p>
          <ol className="funnel">{data.funnel.map((step) => <li key={step.name}><span>{t(`steps.${step.name}`)}</span><span className="funnel-bar"><i style={{ width: `${(step.total / peak) * 100}%` }} /></span><strong>{step.total}</strong><span className="hint">{first > 0 && t('fromFirst', { percent: Math.round((step.total / first) * 100) })}</span></li>)}</ol>
        </section>
        <section className="section"><h2>{t('byDay')}</h2>{chart('visits', t('visits'))}{chart('registered', t('registeredCol'))}
          <details><summary>{t('details')}</summary><table><thead><tr><th>{t('day')}</th><th className="num">{t('visits')}</th><th className="num">{t('registeredCol')}</th></tr></thead><tbody>{data.daily.map((row) => <tr key={row.day}><td>{day(row.day)}</td><td className="num">{row.visits}</td><td className="num">{row.registered}</td></tr>)}</tbody></table></details>
        </section>
        <section className="section"><h2>{t('sources')}</h2><table><tbody>{data.sources.map((row) => <tr key={row.key}><td>{t(`source.${row.key}`)}</td><td className="num">{row.total}</td><td className="num">{Math.round((row.total / total) * 100)}%</td></tr>)}</tbody></table></section>
      </>}
      <p className="hint">{t('privacy')}</p>
    </>
  );
}

async function Promotions() {
  const [t, to, te, locale, rows] = await Promise.all([getTranslations('admin'), getTranslations('org'), getTranslations('event'), getLocale(), mine<{ id: string; plan: 'home'; price: number; code: string; status: 'awaiting' | 'review' | 'active' | 'rejected'; endsAt: string | null; createdAt: string; event: { slug: string; title: L10n }; organizer: string }[]>('admin/promotions')]);
  if (!rows?.length) return <p>{t('nothing')}</p>;
  return <>{rows.map((row) => (
    <article className="review" key={row.id}>
      <h2><Link prefetch={false} href={`/events/${row.event.slug}`}>{pick(row.event.title, locale)}</Link></h2>
      <p><span className={`state state-${row.status === 'active' ? 'published' : row.status}`}>{to(`promoStatus.${row.status}`, { until: row.endsAt ? dayMonth(row.endsAt, locale) : '' })}</span> {row.organizer}, {dateTime(row.createdAt, locale)}</p>
      <p>{t('plan')}: {to(`plans.${row.plan}`)}. {t('amount')}: <strong>{te('payable', { amount: row.price })}</strong>. {t('code')}: <strong>{row.code}</strong></p>
      {['awaiting', 'review'].includes(row.status) && <div className="actions"><Act path={`promotions/${row.id}`} body={{ status: 'active' }} className="button button-small">{t('confirmPay')}</Act><Act path={`promotions/${row.id}`} body={{ status: 'rejected' }}>{t('rejectPay')}</Act></div>}
    </article>
  ))}</>;
}

async function Newsletter() {
  const [t, locale, data] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ items: { id: string; subject: L10n; body: L10n; sentAt: string | null; recipients: number }[]; subscribers: number }>('admin/newsletters')]);
  if (!data) return null;
  return (
    <>
      <p className="lead">{t('subscribersN', { count: data.subscribers })}</p>
      {data.items.map((row) => (
        <details className="review" key={row.id}><summary>{pick(row.subject, locale)} {row.sentAt && <span className="hint">({t('sentN', { count: row.recipients })}, {dateTime(row.sentAt, locale)})</span>}</summary>
          {row.sentAt ? <p style={{ whiteSpace: 'pre-line' }}>{pick(row.body, locale)}</p> : <NewsletterForm letter={row} subscribers={data.subscribers} />}
        </details>
      ))}
      <section className="section"><h2>{t('newLetter')}</h2><NewsletterForm key={data.items.length} subscribers={data.subscribers} /></section>
    </>
  );
}

async function Templates() {
  const [t, rows] = await Promise.all([getTranslations('admin'), mine<{ key: 'verify'; vars: string[]; changed: boolean; content: Record<'uk' | 'en', { subject: string; body: string; button: string }> }[]>('admin/templates')]);
  return <><p className="lead">{t('templatesText')}</p>{rows?.map((row) => <details className="review" key={row.key}><summary>{t(`tpl.${row.key}`)} {row.changed && <span className="hint">({t('changed').toLowerCase()})</span>}</summary><TemplateForm key={JSON.stringify(row.content)} name={row.key} vars={row.vars} changed={row.changed} content={row.content} /></details>)}</>;
}

async function Health() {
  const [t, locale, data] = await Promise.all([getTranslations('admin'), getLocale(), mine<{ errors: { fingerprint: string; source: string; message: string; stack: string; path: string; count: number; lastSeenAt: string; resolvedAt: string | null }[]; mail: Partial<Record<'sent' | 'queued' | 'failed', number>>; failed: { id: number; toEmail: string; subject: string; error: string; createdAt: string }[]; smtp: boolean; paymentsMode: string }>('admin/health')]);
  if (!data) return null;
  return (
    <>
      {!data.smtp && <p className="notice">{t('noSmtp')}</p>}
      {data.paymentsMode === 'test' && <p className="notice">{t('testPayments')}</p>}
      <p>{t('mailQueue', { sent: data.mail.sent ?? 0, queued: data.mail.queued ?? 0, failed: data.mail.failed ?? 0 })}</p>
      {data.failed.length > 0 && <details className="review"><summary>{t('failedMail')}</summary><ul>{data.failed.map((row) => <li key={row.id}>{row.toEmail}, {row.subject}, {dateTime(row.createdAt, locale)}: {row.error}</li>)}</ul></details>}
      {data.errors.length === 0 && <p className="section">{t('healthOk')}</p>}
      {data.errors.map((row) => (
        <article className="review" key={row.fingerprint}>
          <h2 className="mono">{row.message}</h2>
          <p>{row.source}, <code>{row.path}</code>. {t('healthTimes', { count: row.count })}. {t('healthLast')}: {dateTime(row.lastSeenAt, locale)}</p>
          {row.stack && <details><summary>{t('details')}</summary><pre>{row.stack}</pre></details>}
          {row.resolvedAt ? <span className="state state-published">{t('resolved')}</span> : <Act path={`health/${row.fingerprint}/resolved`} className="button button-line button-small">{t('resolved')}</Act>}
        </article>
      ))}
    </>
  );
}
