'use client';
import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';

type Common = { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, children }: Common & { children: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined })}
      {(error || hint) && <p id={`${id}-note`} className={error ? 'error' : 'hint'}>{error || hint}</p>}
    </div>
  );
}
export const Input = ({ label, hint, error, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) => <Field {...{ label, hint, error }}>{(props) => <input {...rest} {...props} />}</Field>;
export const Area = ({ label, hint, error, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) => <Field {...{ label, hint, error }}>{(props) => <textarea rows={5} {...rest} {...props} />}</Field>;

/** Поле-приманка: людина його не бачить, а бот заповнює. */
export const Honeypot = () => <div className="trap" aria-hidden="true"><label>Website<input name="website2" tabIndex={-1} autoComplete="off" /></label></div>;

/** Дані форми як об'єкт. CAPTCHA перейменовуємо на поле, якого чекає API. */
export function values(form: HTMLFormElement): Record<string, string> {
  const { 'cf-turnstile-response': captcha, ...data } = Object.fromEntries(new FormData(form)) as Record<string, string>;
  return captcha ? { ...data, captcha } : data;
}
