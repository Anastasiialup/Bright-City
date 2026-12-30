import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { OrderPlan, PromotionPay } from '@/components/organizer-client';
import { Breadcrumbs } from '@/components/ui';
import { mine, requireMe } from '@/lib/api';
import { dayMonth, pick } from '@/lib/format';
import { privateMetadata } from '@/lib/private-page';
import type { EventDraft, PayTo } from '@/lib/types';

export const generateMetadata = () => privateMetadata('org', 'promotion');
type Plan = 'home' | 'top';
type Item = { id: string; eventId: string; plan: Plan; price: number; code: string; status: 'awaiting' | 'review' | 'active' | 'rejected'; endsAt: string | null };

export default async function Promote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireMe(`/organizer/events/${id}/promote`);
  const [locale, t, te, event, data] = await Promise.all([getLocale(), getTranslations('org'), getTranslations('event'), mine<EventDraft>(`organizer/events/${encodeURIComponent(id)}`), mine<{ plans: Record<Plan, { price: number; days: number }>; payTo: PayTo | null; items: Item[] }>('organizer/promotions')]);
  if (!event || !data) notFound();
  const items = data.items.filter((item) => item.eventId === id);
  const unpaid = items.find((item) => item.status === 'awaiting');
  return (
    <>
      <Breadcrumbs items={[{ name: t('title'), href: '/organizer' }, { name: pick(event.title, locale) }]} />
      <h1>{t('promotion')}</h1><p className="lead">{t('promoText')}</p>
      <div className="plans section">
        {(['home', 'top'] as const).map((plan) => {
          const current = items.find((item) => item.plan === plan && (item.status !== 'active' || Date.parse(item.endsAt ?? '') > Date.now()));
          return (
            <section key={plan}>
              {/* Схема сторінки: жовтим показано, де стоятиме подія */}
              <svg viewBox="0 0 240 110" aria-hidden="true"><rect width="240" height="110" fill="#b9cbe6" />{plan === 'home'
                ? <><rect x="14" y="14" width="104" height="82" fill="#ffc93c" /><g fill="#182a45"><rect x="126" y="14" width="46" height="37" /><rect x="180" y="14" width="46" height="37" /><rect x="126" y="59" width="46" height="37" /><rect x="180" y="59" width="46" height="37" /></g></>
                : <><rect x="14" y="12" width="212" height="22" fill="#ffc93c" />{[42, 64, 86].map((y) => <rect key={y} x="14" y={y} width="212" height="14" fill="#182a45" />)}</>}</svg>
              <h2>{t(`plans.${plan}`)}</h2><p>{t(`planText.${plan}`)}</p>
              <p className="plan-price"><strong>{te('payable', { amount: data.plans[plan].price })}</strong> / {t('planDays', { days: data.plans[plan].days })}</p>
              {current && <p><span className={`state state-${current.status === 'active' ? 'published' : current.status}`}>{t(`promoStatus.${current.status}`, { until: current.endsAt ? dayMonth(current.endsAt, locale) : '' })}</span></p>}
              {event.status === 'published' && !['awaiting', 'review'].includes(current?.status ?? '') && <OrderPlan id={id} plan={plan} />}
            </section>
          );
        })}
      </div>
      {unpaid && data.payTo && <div className="narrow section"><PromotionPay id={unpaid.id} code={unpaid.code} amount={te('payable', { amount: unpaid.price })} payTo={data.payTo} /></div>}
    </>
  );
}
