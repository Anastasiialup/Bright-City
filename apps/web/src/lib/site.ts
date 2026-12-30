/** Назва живе лише тут. Щоб перейменувати проєкт, змініть SITE_NAME і MAIL_FROM у .env. */
export const SITE_NAME = 'Bright City';
export const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
export const INDEXABLE = process.env.SITE_INDEXABLE === 'true';
/** Те саме, що Europe/Kyiv, але цю назву знають і старі браузери. */
export const TIME_ZONE = 'Europe/Kiev';
