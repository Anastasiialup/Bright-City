'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { track } from '@/lib/track';

/** Google Maps важка й ставить свої cookie, тому завантажується лише за бажанням. */
export function MapButton({ query, title }: { query: string; title: string }) {
  const t = useTranslations('event');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const q = encodeURIComponent(query);
  return (
    <div className="map">
      {open ? <iframe title={title} src={`https://www.google.com/maps?q=${q}&hl=${locale}&z=16&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : <button className="button button-line" onClick={() => setOpen(true)}>{t('showMap')}</button>}
      <a href={`https://www.google.com/maps/dir/?api=1&destination=${q}`} target="_blank" rel="noopener nofollow">{t('route')}</a>
    </div>
  );
}

export function Share({ url, title }: { url: string; title: string }) {
  const t = useTranslations('event');
  const [copied, setCopied] = useState(false);
  const [u, text] = [encodeURIComponent(url), encodeURIComponent(title)];
  return (
    <div className="share">
      <span>{t('share')}</span>
      <a href={`https://t.me/share/url?url=${u}&text=${text}`} target="_blank" rel="noopener nofollow">Telegram</a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener nofollow">Facebook</a>
      <a href={`viber://forward?text=${text}%20${u}`} rel="nofollow">Viber</a>
      <button className="link" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => undefined)}>{copied ? t('copied') : t('copy')}</button>
    </div>
  );
}

export function ViewCounter({ eventId }: { eventId: string }) {
  useEffect(() => {
    // Одна людина за сеанс — один перегляд
    const key = `seen:${eventId}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* сховище заборонене: рахуємо як є */ }
    track('event_view', { eventId });
  }, [eventId]);
  return null;
}
