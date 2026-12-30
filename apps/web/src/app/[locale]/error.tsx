'use client';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { reportError } from '@/lib/track';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('errors');
  useEffect(() => reportError(error), [error]);
  return <div className="wrap page narrow lost"><h1>{t('crashTitle')}</h1><p className="lead">{t('crashText')}</p><button className="button" onClick={reset}>{t('retry')}</button></div>;
}
