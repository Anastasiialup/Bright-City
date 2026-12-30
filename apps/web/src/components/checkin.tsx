'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { dateTime, pick } from '@/lib/format';
import { send, SendError } from '@/lib/send';
import type { L10n } from '@/lib/types';
import { Input, values } from './fields';

type Verdict = { result: 'valid' | 'accepted' | 'used' | 'invalid'; holder: string; type: L10n | null; title: L10n; startsAt: string; code: string; checkedInAt?: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** У QR-коді повна адреса, але перевіряємо лише код: чужий сайт у посиланні ні на що не вплине. */
const codeFrom = (text: string) => text.match(/(?:\/checkin\/|^)([A-Z0-9]{8,20})$/i)?.[1].toUpperCase();

/** Вбудоване розпізнавання браузера, а де його немає (iPhone) — невелика бібліотека, що завантажується лише тут. */
async function reader(): Promise<(video: HTMLVideoElement) => Promise<string | undefined>> {
  const Native = (window as unknown as { BarcodeDetector?: { new (options: object): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch((): string[] => [])).includes('qr_code')) {
    const detector = new Native({ formats: ['qr_code'] });
    return async (video) => (await detector.detect(video).catch(() => []))[0]?.rawValue;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  return async (video) => {
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = video.videoWidth * scale; canvas.height = video.videoHeight * scale;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data;
  };
}

export function Checkin({ code }: { code?: string }) {
  const t = useTranslations('checkin');
  const te = useTranslations('errors');
  const locale = useLocale();
  const video = useRef<HTMLVideoElement>(null);
  const last = useRef({ code: '', at: 0 });
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [problem, setProblem] = useState('');
  const [camera, setCamera] = useState(false);
  const [hint, setHint] = useState('');
  const [count, setCount] = useState(0);

  const check = useCallback(async (value: string, accept: boolean) => {
    setProblem('');
    try {
      const result = await send<Verdict>(accept ? 'POST' : 'GET', `checkin/${encodeURIComponent(value)}`);
      setVerdict(result);
      if (accept) { if (result.result === 'accepted') setCount((n) => n + 1); navigator.vibrate?.(result.result === 'accepted' ? 80 : [120, 80, 120]); }
    } catch (cause) {
      const { code: reason } = cause as SendError;
      setVerdict(null);
      setProblem(reason === 'forbidden' ? t('forbidden') : reason === 'not_found' || reason === 'validation' ? t('notFound') : te.has(reason as 'unknown') ? te(reason as 'unknown') : te('unknown'));
      if (accept) navigator.vibrate?.([120, 80, 120]);
    }
  }, [t, te]);

  useEffect(() => { if (code) void check(code, false); }, [code, check]);

  useEffect(() => {
    if (!camera) return;
    let stream: MediaStream | undefined;
    let stopped = false;
    void (async () => {
      if (!navigator.mediaDevices) { setHint(t('cameraInsecure')); setCamera(false); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { setHint(t('cameraDenied')); setCamera(false); return; }
      if (stopped || !video.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      const read = await reader();
      while (!stopped) {
        const text = video.current && video.current.videoWidth > 0 ? await read(video.current) : undefined;
        const found = text && codeFrom(text);
        // Той самий квиток у кадрі не надсилаємо повторно кілька секунд
        if (found && !stopped && (found !== last.current.code || Date.now() - last.current.at > 5000)) { last.current = { code: found, at: Date.now() }; await check(found, true); }
        else if (found) last.current.at = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((track) => track.stop()); };
  }, [camera, check, t]);

  return (
    <div className="narrow stack scanner">
      <h1>{t('title')}</h1>
      {camera && <div className="viewfinder"><video ref={video} muted playsInline /><i aria-hidden="true" /></div>}
      <div aria-live="assertive">
        {problem && <div className="verdict verdict-invalid"><h2>{problem}</h2></div>}
        {verdict && (
          <div className={`verdict verdict-${verdict.result}`} key={verdict.code + verdict.result}>
            <h2>{t(verdict.result)}</h2>
            <p><strong>{verdict.holder}</strong>{verdict.type && <>, {pick(verdict.type, locale)}</>}<br />{pick(verdict.title, locale)}<br />{dateTime(verdict.startsAt, locale)}</p>
            {verdict.checkedInAt && <p>{t('at', { time: dateTime(verdict.checkedInAt, locale) })}</p>}
            {verdict.result === 'invalid' && <p>{t('invalidText')}</p>}
            {verdict.result === 'valid' && <button className="button" onClick={() => check(verdict.code, true)}>{t('accept')}</button>}
          </div>
        )}
      </div>
      <p className="hint">{hint || t('cameraHint')}</p>
      <div className="actions"><button className={`button ${camera ? 'button-line' : ''}`} onClick={() => { setHint(''); setCamera(!camera); }}>{camera ? t('cameraStop') : t('camera')}</button><span role="status">{t('count', { count })}</span></div>
      <details open={!camera && !code}><summary>{t('manual')}</summary>
        <form className="form" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const next = values(form).code.trim(); if (next) void check(next, false).then(() => form.reset()); }}>
          <Input name="code" label={t('enter')} autoComplete="off" autoCapitalize="characters" required maxLength={20} />
          <button className="button button-line">{t('title')}</button>
        </form>
      </details>
    </div>
  );
}
