import type { Locale } from '@/i18n/routing';
import { TIME_ZONE } from './site';
import type { L10n } from './types';

export const pick = (text: L10n | null | undefined, locale: Locale) => text?.[locale] || text?.uk || '';
/** Чи є в тексту власний переклад, а не підставлена українська. */
export const translated = (locale: Locale, ...texts: L10n[]) => locale === 'uk' || texts.every((text) => text.en);


const lang = (locale: Locale) => (locale === 'uk' ? 'uk-UA' : 'en-GB');
const format = (date: string | Date, locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang(locale), { timeZone: TIME_ZONE, ...options }).format(new Date(date));

export const time = (date: string, l: Locale) => format(date, l, { hour: '2-digit', minute: '2-digit' });
export const dayNumber = (date: string | Date, l: Locale) => format(date, l, { day: 'numeric' });
export const weekday = (date: string | Date, l: Locale, width: 'short' | 'long' = 'short') => format(date, l, { weekday: width });
export const month = (date: string | Date, l: Locale) => format(date, l, { day: 'numeric', month: 'long' }).replace(/^[\d\s]+/, '');
export const dayMonth = (date: string | Date, l: Locale) => format(date, l, { day: 'numeric', month: 'long' });
export const fullDate = (date: string, l: Locale) => format(date, l, { day: 'numeric', month: 'long', year: 'numeric' });
export const longDate = (date: string, l: Locale) => format(date, l, { weekday: 'long', day: 'numeric', month: 'long' });
export const dateTime = (date: string, l: Locale) => format(date, l, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** «2026-12-29» за київським часом */
export const kyivDay = (date: string | Date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(date));
export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
/** Значення для <input type="datetime-local"> */
export const toKyivInput = (iso: string) => new Date(iso).toLocaleString('sv-SE', { timeZone: TIME_ZONE }).slice(0, 16).replace(' ', 'T');
/** Київський час без зони → ISO в UTC, з урахуванням переведення годинника */
export function fromKyiv(local: string): string {
  const wanted = Date.parse(`${local.length === 16 ? `${local}:00` : local}Z`);
  if (Number.isNaN(wanted)) return '';
  const shownAt = (ms: number) => Date.parse(`${new Date(ms).toLocaleString('sv-SE', { timeZone: TIME_ZONE }).replace(' ', 'T')}Z`);
  let ms = wanted;
  for (let i = 0; i < 2; i++) ms += wanted - shownAt(ms);
  return new Date(ms).toISOString();
}
/** Час у форматі schema.org зі зсувом: 2026-04-15T18:30:00+03:00 */
export function isoOffset(iso: string) {
  const local = new Date(iso).toLocaleString('sv-SE', { timeZone: TIME_ZONE }).replace(' ', 'T');
  const hours = Math.round((Date.parse(`${local}Z`) - Date.parse(iso)) / 3_600_000);
  return `${local}+0${hours}:00`;
}

/** Завантаження зберігає три розміри з однаковою назвою. */
export function imageSet(url: string) {
  const at = (width: number) => url.replace(/-1600\.webp$/, `-${width}.webp`);
  return { src: at(960), srcSet: [480, 960, 1600].map((width) => `${at(width)} ${width}w`).join(', ') };
}
