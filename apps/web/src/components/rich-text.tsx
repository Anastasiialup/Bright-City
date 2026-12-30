import type { ReactNode } from 'react';

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|\/(?!\/))[^\s)]+)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    out.push(text.slice(last, match.index));
    const outside = match[3]?.startsWith('http');
    out.push(match[1] ? <strong key={match.index}>{match[1]}</strong>
      : <a key={match.index} href={match[3]} {...(outside && { rel: 'nofollow ugc noopener', target: '_blank' })}>{match[2]}</a>);
    last = match.index + match[0].length;
  }
  return [...out, text.slice(last)];
}

const BULLET = /^[-•]\s+/;
const NUMBER = /^\d+[.)]\s+/;

/**
 * Маленька розмітка для описів, статей і сторінок. Будує елементи React,
 * тож чужий HTML чи скрипт із тексту виконатися не може.
 */
export function RichText({ text, top = 2 }: { text: string; top?: 2 | 3 }) {
  const Big = `h${top}` as 'h2';
  const Small = `h${top + 1}` as 'h3';
  const blocks = text.replace(/\r/g, '').replace(/^(#{2,3} .+)$/gm, '\n$1\n').split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="prose">
      {blocks.flatMap((block, i) => {
        if (block.startsWith('### ')) return <Small key={i}>{inline(block.slice(4))}</Small>;
        if (block.startsWith('## ')) return <Big key={i}>{inline(block.slice(3))}</Big>;
        const parts: ReactNode[] = [];
        let group: { kind: 'ul' | 'ol' | 'p'; lines: string[] } | undefined;
        const flush = () => {
          if (!group) return;
          const key = `${i}-${parts.length}`;
          const { kind: Kind, lines } = group;
          parts.push(Kind === 'p' ? <p key={key}>{inline(lines.join(' '))}</p> : <Kind key={key}>{lines.map((line, n) => <li key={n}>{inline(line)}</li>)}</Kind>);
        };
        for (const line of block.split('\n')) {
          const kind = BULLET.test(line) ? 'ul' as const : NUMBER.test(line) ? 'ol' as const : 'p' as const;
          if (group?.kind !== kind) { flush(); group = { kind, lines: [] }; }
          group.lines.push(line.replace(kind === 'ul' ? BULLET : kind === 'ol' ? NUMBER : /^$/, ''));
        }
        flush();
        return parts;
      })}
    </div>
  );
}
