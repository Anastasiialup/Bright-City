'use client';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

type Photo = { src: string; srcSet: string; full: string; alt: string };

export function Gallery({ photos }: { photos: Photo[] }) {
  const t = useTranslations('event');
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const go = (step: number) => setAt((old) => (old + step + photos.length) % photos.length);
  const photo = photos[at];
  return (
    <>
      <ul className="gallery">
        {photos.map((item, i) => (
          <li key={item.full}><button type="button" onClick={() => { setAt(i); dialog.current?.showModal(); }} aria-label={t('openPhoto', { n: i + 1 })}>
            {/* eslint-disable-next-line @next/next/no-img-element -- розміри підготував API */}
            <img src={item.src} srcSet={item.srcSet} sizes="(max-width: 760px) 45vw, 230px" alt={item.alt} width="480" height="360" loading="lazy" decoding="async" />
          </button></li>
        ))}
      </ul>
      {/* Клік по тлу закриває перегляд, а Escape працює сам */}
      <dialog ref={dialog} className="lightbox" onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }} onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- те саме */}
        <img src={photo.src} srcSet={photo.srcSet} sizes="95vw" alt={photo.alt} />
        <div className="lightbox-bar">
          {photos.length > 1 && <><button type="button" onClick={() => go(-1)} aria-label={t('prevPhoto')}>‹</button><span>{at + 1} / {photos.length}</span><button type="button" onClick={() => go(1)} aria-label={t('nextPhoto')}>›</button></>}
          <button type="button" onClick={() => dialog.current?.close()}>{t('closePhoto')}</button>
        </div>
      </dialog>
    </>
  );
}

/** Плеєр стороннього сайту завантажується лише після натискання: швидше й без чужих cookie. */
export function Video({ url, title }: { url: string; title: string }) {
  const t = useTranslations('event');
  const [open, setOpen] = useState(false);
  const youtube = url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
  const vimeo = url.match(/vimeo\.com\/(\d+)/)?.[1];
  const src = youtube ? `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1` : vimeo ? `https://player.vimeo.com/video/${vimeo}?autoplay=1&dnt=1` : '';
  if (!src) return null;
  return (
    <div className="video">
      {open ? <iframe src={src} title={title} allow="autoplay; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
        : <button type="button" onClick={() => setOpen(true)}><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 4h48v56H8z" fill="#ffc93c" /><path d="m25 19 22 13-22 13z" fill="#182a45" /></svg><strong>{t('playVideo')}</strong><span>{t('videoNote', { host: youtube ? 'YouTube' : 'Vimeo' })}</span></button>}
    </div>
  );
}
