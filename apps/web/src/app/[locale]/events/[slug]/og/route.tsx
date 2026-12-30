import { theme } from '@/components/poster';
import type { Locale } from '@/i18n/routing';
import { api } from '@/lib/api';
import { dayMonth, pick, time } from '@/lib/format';
import { ogImage } from '@/lib/og';

export async function GET(_: Request, { params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { slug, ...rest } = await params;
  const locale = rest.locale as Locale;
  const found = await api.resolve(slug);
  if (found?.type !== 'event') return new Response(null, { status: 404 });
  const { event } = found;
  return ogImage({
    title: pick(event.title, locale), wall: theme(event.category.slug).bg,
    lines: [`${dayMonth(event.startsAt, locale)}, ${time(event.startsAt, locale)}`, event.format === 'online' ? (locale === 'uk' ? 'Онлайн' : 'Online') : pick(event.venue, locale) || pick(event.city?.name, locale)],
  });
}
