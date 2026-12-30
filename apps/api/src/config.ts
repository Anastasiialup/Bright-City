import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(import.meta.dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;

function required(name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Не задано ${name}. Скопіюйте .env.example у .env і заповніть.`);
  return value;
}

/** Окремі поля зручніші за один рядок: у паролі та адресі не треба екранувати символи. SMTP_URL теж працює. */
function smtp() {
  const gmail = env.SMTP_HOST === 'smtp.gmail.com';
  const user = (env.SMTP_USER || '').trim();
  // Google показує пароль застосунку групами по чотири літери, і його часто копіюють разом із пробілами
  const pass = gmail ? (env.SMTP_PASSWORD || '').replace(/\s/g, '') : env.SMTP_PASSWORD || '';
  const port = Number(env.SMTP_PORT || 465);
  const host = env.SMTP_HOST || '';
  const local = ['localhost', '127.0.0.1'].includes(host);
  const transport = env.SMTP_URL || (host && user && pass ? { host, port, secure: port === 465, requireTLS: port !== 465 && !local, auth: { user, pass }, pool: true as const, maxConnections: 1 } : null);
  return {
    transport,
    from: env.MAIL_FROM || (user.includes('@') ? `Bright City <${user}>` : 'Bright City <no-reply@localhost>'),
    // Gmail після 500 листів блокує відправлення на добу, тому зупиняємося раніше
    dailyLimit: Number(env.MAIL_DAILY_LIMIT || (gmail ? 450 : 0)),
  };
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  migrationUrl: env.DATABASE_URL_UNPOOLED || required('DATABASE_URL'),
  siteUrl: (env.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  port: Number(env.PORT || env.API_PORT || 4000),
  trustProxy: Number(env.TRUST_PROXY ?? 1),
  revalidateSecret: env.REVALIDATE_SECRET || '',
  /** Адреса Next.js для скидання кешу; за замовчуванням та сама, що й публічна. */
  webInternalUrl: (env.WEB_INTERNAL_URL || env.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  smtp: smtp(),
  turnstileSecret: env.TURNSTILE_SECRET_KEY || '',
  uploadDir: resolve(import.meta.dirname, '..', env.UPLOAD_DIR || 'uploads'),
  /** test показує лише тестову картку. live бере картку з профілю організатора. */
  payments: { mode: env.PAYMENTS_MODE === 'live' ? 'live' as const : 'test' as const, card: (env.PLATFORM_CARD || '').replace(/\s/g, ''), holder: env.PLATFORM_CARD_HOLDER || '', bank: env.PLATFORM_CARD_BANK || '' },
  /** Куди писати про збої. Порожньо: усім адміністраторам. */
  alertEmail: env.ALERT_EMAIL || '',
  /** Частіша перевірка не дає базі Neon засинати й витрачає безкоштовні години */
  jobsIntervalMinutes: Math.max(1, Number(env.JOBS_INTERVAL_MINUTES || 15)),
  production: env.NODE_ENV === 'production',
  oauth: {
    google: { id: env.GOOGLE_CLIENT_ID || '', secret: env.GOOGLE_CLIENT_SECRET || '' },
    facebook: { id: env.FACEBOOK_CLIENT_ID || '', secret: env.FACEBOOK_CLIENT_SECRET || '' },
  },
};

export const secureCookies = config.siteUrl.startsWith('https://');

if (config.production && (config.revalidateSecret.length < 16 || config.revalidateSecret === 'change-me')) {
  throw new Error('REVALIDATE_SECRET має бути випадковим рядком від 16 символів.');
}
