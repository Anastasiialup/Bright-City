import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SITE_NAME } from './site';

const font = (name: string) => readFile(join(process.cwd(), 'src/fonts', name));

/** Картка для соцмереж 1200×630: фасад будинку, у якому світиться одне вікно. */
export async function ogImage({ title, lines, wall }: { title: string; lines: string[]; wall: string }) {
  const [cyrillic, latin] = await Promise.all([font('og-cyrillic.ttf'), font('og-latin.ttf')]);
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#b9cbe6', fontFamily: 'Latin, Cyrillic', color: '#182a45' }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 800, padding: '56px 40px 56px 64px' }}>
        <div style={{ display: 'flex', fontSize: 44 }}>{SITE_NAME}</div>
        <div style={{ display: 'flex', fontSize: title.length > 60 ? 84 : 108, lineHeight: 0.95 }}>{title}</div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 46, lineHeight: 1.15 }}>{lines.map((line) => <div key={line} style={{ display: 'flex' }}>{line}</div>)}</div>
      </div>
      <div style={{ display: 'flex', position: 'relative', width: 400, height: 630 }}>
        <div style={{ position: 'absolute', left: 20, top: 90, width: 330, height: 540, background: wall }} />
        <div style={{ position: 'absolute', left: 4, top: 70, width: 362, height: 30, background: '#182a45' }} />
        {Array.from({ length: 12 }, (_, i) => <div key={i} style={{ position: 'absolute', left: 62 + (i % 3) * 92, top: 140 + Math.floor(i / 3) * 118, width: 62, height: 78, background: i === 4 ? '#ffc93c' : 'rgba(0,0,0,0.28)' }} />)}
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: 'Cyrillic', data: cyrillic, weight: 800 }, { name: 'Latin', data: latin, weight: 800 }], headers: { 'cache-control': 'public, max-age=86400' } },
  );
}
