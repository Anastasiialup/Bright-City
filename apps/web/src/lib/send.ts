'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

export class SendError extends Error {
  constructor(readonly code: string, readonly fields: Record<string, string> = {}) { super(code); }
}

export async function send<T = { ok: true }>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(`/api/${path}`, {
    method, cache: 'no-store',
    headers: body && !form ? { 'content-type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new SendError('network');
  const data = await res.json().catch(() => null);
  if (res.ok) return data as T;
  throw new SendError(res.status === 429 ? 'too_many' : res.status === 413 ? 'bad_image' : data?.code ?? 'unknown', data?.fields);
}

/** Стан запиту для форм: чи триває, загальна помилка та помилки полів уже мовою сторінки. */
export function useSend() {
  const t = useTranslations('errors');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setPending(true); setError(''); setFields({});
    try {
      return await action();
    } catch (cause) {
      const failure = cause instanceof SendError ? cause : new SendError('unknown');
      setError(t.has(failure.code as 'unknown') ? t(failure.code as 'unknown') : t('unknown'));
      setFields(Object.fromEntries(Object.entries(failure.fields).map(([name, rule]) =>
        [name, t.has(`field.${rule}` as 'field.invalid') ? t(`field.${rule}` as 'field.invalid') : t('field.invalid')])));
      // Переносимо фокус на перше поле з помилкою, коли React його позначить
      if (Object.keys(failure.fields).length) setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid]')?.focus(), 50);
    } finally {
      setPending(false);
    }
  }
  return { pending, error, fields, run };
}
