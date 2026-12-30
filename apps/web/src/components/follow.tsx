'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { send, useSend } from '@/lib/send';

const signedIn = () => /(?:^|; )bc_role=/.test(document.cookie);

export function FollowButton({ kind, slug }: { kind: 'organizer' | 'city'; slug: string }) {
  const t = useTranslations('event');
  const pathname = usePathname();
  const { pending, error, run } = useSend();
  const [on, setOn] = useState<boolean | null>(null);
  const [guest, setGuest] = useState(false);
  useEffect(() => {
    if (!signedIn()) return setGuest(true);
    send<{ following: boolean }>('GET', `me/following?kind=${kind}&slug=${slug}`).then((data) => setOn(data.following)).catch(() => setGuest(true));
  }, [kind, slug]);
  const bell = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a6 6 0 0 0-6 6v5l-2 4h16l-2-4V8a6 6 0 0 0-6-6M9 19a3 3 0 0 0 6 0z" fill="currentColor" /></svg>;
  return (
    <p className="follow">
      {guest ? <Link className="button button-line button-small" href={{ pathname: '/login', query: { next: pathname } }} rel="nofollow">{bell}{t('follow')}</Link>
        : <button className={`button button-small ${on ? '' : 'button-line'}`} aria-pressed={Boolean(on)} disabled={pending || on === null} onClick={() => run(async () => setOn((await send<{ following: boolean }>(on ? 'DELETE' : 'PUT', 'me/follows', { kind, slug })).following))}>{bell}{on ? t('following') : t('follow')}</button>}
      <span className="hint">{error || t('followHint')}</span>
    </p>
  );
}
