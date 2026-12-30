import { hasLocale } from 'next-intl';
import { routing } from '@/i18n/routing';
import { api } from '@/lib/api';
import { pick } from '@/lib/format';
import { absolute } from '@/lib/seo';
import { SITE_NAME } from '@/lib/site';

export async function GET(_: Request, { params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const found = await api.resolve(slug);
  if (!hasLocale(routing.locales, locale) || found?.type !== 'event') return new Response(null, { status: 404 });
  const { event } = found;
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const url = absolute(locale, `/events/${slug}`);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${SITE_NAME}//UK`, 'BEGIN:VEVENT', `UID:${event.id}`, `DTSTAMP:${stamp(event.updatedAt)}`,
    `DTSTART:${stamp(event.startsAt)}`, `DTEND:${stamp(event.endsAt)}`, `SUMMARY:${text(pick(event.title, locale))}`,
    `DESCRIPTION:${text(`${pick(event.summary, locale)}\n${url}`)}`, `URL:${url}`,
    `LOCATION:${text(event.format === 'online' ? 'Online' : [pick(event.venue, locale), pick(event.address, locale), pick(event.city?.name, locale)].filter(Boolean).join(', '))}`,
    `STATUS:${event.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR',
  ];
  // RFC 5545: рядок до 75 байтів, продовження починається з пробілу
  const fold = (line: string) => {
    let out = ''; let size = 0;
    for (const char of line) {
      const bytes = Buffer.byteLength(char);
      if (size + bytes > 74) { out += '\r\n '; size = 1; }
      out += char; size += bytes;
    }
    return out;
  };
  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${slug}.ics"` } });
}
