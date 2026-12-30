import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { addDays, dayNumber, month, weekday } from '@/lib/format';
import { random } from './poster';

type Building = { body: string; roof?: string; wall: string; trim: string; grid: [cols: number, rows: number, left: number, top: number, dx: number, dy: number]; w?: number; h?: number };

/** Сім будинків, по одному на день. Низ у всіх на лінії 260. */
const BUILDINGS: Building[] = [
  { wall: '#3c5a86', trim: '#2c456b', body: 'M12 260V92H148V260Z', roof: 'M6 84H154V96H6ZM112 84V56H116V84ZM104 62H124V65H104Z', grid: [4, 5, 26, 110, 30, 28] },
  { wall: '#7d4a68', trim: '#5f3550', body: 'M16 260V140H144V260Z', roof: 'M8 142L80 78L152 142ZM112 88H126V120H112Z', grid: [4, 3, 30, 158, 28, 32] },
  { wall: '#8a5a44', trim: '#6b4333', body: 'M44 260L50 92H110L116 260Z', roof: 'M36 94V52H124V94ZM36 52V40H50V52ZM59 52V40H73V52ZM87 52V40H101V52ZM110 52V40H124V52Z', grid: [2, 5, 62, 106, 24, 29] },
  { wall: '#2f6b72', trim: '#234f55', body: 'M4 260V150H156V260Z', roof: 'M0 152V136H160V152ZM24 136L80 104L136 136Z', grid: [5, 3, 18, 166, 27, 30] },
  { wall: '#4d5a94', trim: '#394476', body: 'M10 260V160H58V100H102V52H150V260Z', roof: 'M4 154H60V164H4ZM54 94H104V104H54ZM98 44H156V56H98Z', grid: [4, 6, 22, 66, 34, 31] },
  { wall: '#6a6f4a', trim: '#505437', body: 'M14 260V130H146V260Z', roof: 'M8 132L24 98H92V132ZM92 132V98C92 66 146 66 146 98V132ZM117 74V54H121V74Z', grid: [4, 4, 28, 144, 29, 28] },
  { wall: '#35507a', trim: '#263c5e', body: 'M34 260V48H126V260Z', roof: 'M28 40H132V52H28ZM62 40V22H98V40Z', grid: [3, 7, 46, 64, 27, 27] },
];
/** Чи потрапляє вікно на стіну (сходинки та вузька вежа вужчі за сітку). */
const inside = (index: number, x: number, y: number) => index !== 4 || (x < 58 ? y > 166 : x < 100 ? y > 106 : true);

export function Skyline({ today, counts, base }: { today: string; counts: Record<string, number>; base: string }) {
  const locale = useLocale();
  const t = useTranslations('home');
  return (
    <ol className="skyline" aria-label={t('skyline')}>
      {BUILDINGS.map((b, index) => {
        const day = addDays(today, index);
        const count = counts[day] ?? 0;
        const [cols, rows, left, top, dx, dy] = b.grid;
        const windows = Array.from({ length: cols * rows }, (_, i) => [left + (i % cols) * dx, top + Math.floor(i / cols) * dy]).filter(([x, y]) => inside(index, x, y) && y < 236);
        const r = random(day);
        const lit = new Set(windows.map((_, i) => ({ i, key: r() })).sort((a, z) => a.key - z.key).slice(0, count).map(({ i }) => i));
        const noon = `${day}T10:00:00Z`;
        const content = (
          <>
            <svg viewBox="0 0 160 260" aria-hidden="true">
              <path d={b.body} fill={b.wall} />
              <path d={b.roof} fill={b.trim} />
              {windows.map(([x, y], i) => <rect key={i} x={x} y={y} width="15" height="18" fill={lit.has(i) ? '#ffc93c' : b.trim} className={lit.has(i) ? 'lit' : undefined} />)}
            </svg>
            <span className="skyline-day">
              <span className="skyline-week">{index === 0 ? t('today') : weekday(noon, locale)}</span>
              <span className="skyline-date">{dayNumber(noon, locale)}<span className="sr-only"> {month(noon, locale)}</span></span>
              <span className="skyline-count">{t('dayCount', { count })}</span>
            </span>
          </>
        );
        return (
          <li key={day}>
            {count > 0 ? <Link href={{ pathname: base, query: { from: day, to: day } }} rel="nofollow" prefetch={false}>{content}</Link> : <span className="skyline-empty">{content}</span>}
          </li>
        );
      })}
    </ol>
  );
}
