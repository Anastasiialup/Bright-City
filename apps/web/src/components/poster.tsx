import type { Locale } from '@/i18n/routing';
import { imageSet, pick } from '@/lib/format';
import type { L10n } from '@/lib/types';

/** Колір і малюнок теми. Підкатегорії беруть вигляд батьківської за slug. */
const THEMES: Record<string, { bg: string; fg: string; dim: string; art: Art }> = {
  music: { bg: '#5b2f6e', fg: '#f3a7c0', dim: '#7d4b92', art: 'bars' },
  education: { bg: '#1f4f9c', fg: '#a9d0f5', dim: '#3d6fbd', art: 'stairs' },
  workshops: { bg: '#a8431f', fg: '#ffd0a1', dim: '#c56238', art: 'vessel' },
  stage: { bg: '#8c1f3f', fg: '#ffc2b5', dim: '#ad3d5b', art: 'beam' },
  sport: { bg: '#1c6b4a', fg: '#c3ecb0', dim: '#35896a', art: 'track' },
  business: { bg: '#35465e', fg: '#c5d4e6', dim: '#50647f', art: 'blocks' },
  city: { bg: '#12657a', fg: '#a5e3e0', dim: '#2e8398', art: 'roofs' },
  kids: { bg: '#b85c00', fg: '#ffe49a', dim: '#d67d1e', art: 'kites' },
};
const ALIAS: Record<string, string> = { concerts: 'music', 'open-mic': 'music', it: 'education', lectures: 'education', languages: 'education', crafts: 'workshops', cooking: 'workshops' };
type Art = 'bars' | 'stairs' | 'vessel' | 'beam' | 'track' | 'blocks' | 'roofs' | 'kites';
export const theme = (slug: string) => THEMES[ALIAS[slug] ?? slug] ?? THEMES.city;

/** Псевдовипадкові числа зі slug: афіша події завжди однакова, але в кожної своя. */
export function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const n = (value: number) => Math.round(value * 10) / 10;

function draw(art: Art, seed: string, fg: string, dim: string) {
  const r = random(seed);
  const flip = r() > 0.5;
  const light = '#ffc93c';
  switch (art) {
    case 'bars': return Array.from({ length: 9 }, (_, i) => {
      const height = 40 + r() * 250;
      return <rect key={i} x={20 + i * 41} y={n(400 - height)} width="27" height={n(height)} fill={i === 3 + Math.floor(r() * 3) ? light : i % 2 ? dim : fg} />;
    });
    case 'stairs': { const steps = 5 + Math.floor(r() * 3); const w = 400 / steps; return Array.from({ length: steps }, (_, i) => {
      const height = (i + 1) * (300 / steps); const at = flip ? steps - 1 - i : i;
      return <rect key={i} x={n(at * w)} y={n(400 - height)} width={n(w - 6)} height={n(height)} fill={i === steps - 1 ? light : i % 2 ? fg : dim} />;
    }); }
    case 'vessel': { const belly = 95 + r() * 55; const neck = 34 + r() * 34; const rim = neck + 12; return <>
      <circle cx={flip ? 330 : 70} cy="95" r="52" fill={light} />
      <path d={`M${n(200 - rim)} 120H${n(200 + rim)}V140H${n(200 + neck)}C${n(200 + neck)} 190 ${n(200 + belly)} 210 ${n(200 + belly)} 285C${n(200 + belly)} 340 255 372 240 372H160C145 372 ${n(200 - belly)} 340 ${n(200 - belly)} 285C${n(200 - belly)} 210 ${n(200 - neck)} 190 ${n(200 - neck)} 140H${n(200 - rim)}Z`} fill={fg} />
      <rect y="372" width="400" height="28" fill={dim} /></>; }
    case 'beam': { const x = flip ? 60 : 340; const y = 100 + r() * 40; return <>
      <path d={flip ? `M${x} ${n(y)}L400 180V400H120Z` : `M${x} ${n(y)}L0 180V400H280Z`} fill={dim} />
      <circle cx={x} cy={n(y)} r="34" fill={light} />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${n(i * 72 - 10)} 400a34 34 0 0 1 68 0Z`} fill={i % 2 ? fg : '#5d1028'} />)}</>; }
    case 'track': { const cx = 130 + r() * 140; return <>{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={n(cx)} cy="410" r={290 - i * 52} fill="none" stroke={i === 2 ? fg : dim} strokeWidth={i === 2 ? 26 : 12} />)}
      <circle cx={n(cx + 186 * Math.cos(-1 - r()))} cy={n(410 - 186 * Math.sin(1 + r() * 0.6))} r="26" fill={light} /></>; }
    case 'blocks': return Array.from({ length: 16 }, (_, i) => {
      const kind = r(); const x = (i % 4) * 100; const y = Math.floor(i / 4) * 100;
      return kind < 0.22 ? null : <rect key={i} x={x + 8} y={y + 8} width={kind > 0.75 ? 84 : 38} height="84" fill={kind > 0.92 ? light : kind > 0.5 ? fg : dim} />;
    });
    case 'roofs': { let x = -20; return <><circle cx={flip ? 310 : 90} cy="100" r="44" fill={light} />{Array.from({ length: 5 }, (_, i) => {
      const w = 80 + r() * 40; const h = 110 + r() * 130; const left = x; x += w;
      return <path key={i} d={`M${n(left)} 400V${n(400 - h)}L${n(left + w / 2)} ${n(400 - h - 30 - r() * 40)}L${n(left + w)} ${n(400 - h)}V400Z`} fill={i % 2 ? fg : dim} />;
    })}</>; }
    case 'kites': return Array.from({ length: 6 }, (_, i) => {
      const x = 70 + (i % 3) * 130 + r() * 30; const y = 90 + Math.floor(i / 3) * 170 + r() * 50; const s = 34 + r() * 30;
      return <g key={i}><path d={`M${n(x)} ${n(y + s)}q${n(20 - r() * 40)} 50 0 90`} stroke={dim} strokeWidth="5" fill="none" /><path d={`M${n(x)} ${n(y - s)}L${n(x + s * 0.8)} ${n(y)}L${n(x)} ${n(y + s)}L${n(x - s * 0.8)} ${n(y)}Z`} fill={i === 1 ? light : i % 2 ? dim : fg} /></g>;
    });
  }
}

type Props = { slug: string; category: string; image?: string; alt?: L10n; locale: Locale; sizes?: string; priority?: boolean; className?: string };

/** Завантажена афіша або намальована за темою, якщо фото немає. */
export function Poster({ slug, category, image, alt, locale, sizes = '100vw', priority, className = '' }: Props) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element -- розміри вже підготував API, оптимізатор зайвий
    return <img className={`poster ${className}`} {...imageSet(image)} sizes={sizes} alt={pick(alt, locale)} width="960" height="960" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />;
  }
  const { bg, fg, dim, art } = theme(category);
  return (
    <svg className={`poster ${className}`} viewBox="0 0 400 400" preserveAspectRatio={['vessel', 'kites', 'roofs'].includes(art) ? 'xMidYMid slice' : 'xMidYMax slice'} aria-hidden="true" style={{ background: bg }}>
      {draw(art, slug, fg, dim)}
    </svg>
  );
}
