import Script from 'next/script';

/** Turnstile з'являється лише тоді, коли в .env заданий ключ. */
export function Captcha() {
  const key = process.env.TURNSTILE_SITE_KEY;
  return key ? <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="lazyOnload" /><div className="cf-turnstile" data-sitekey={key} data-theme="light" /></> : null;
}
