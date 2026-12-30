// Спільне для наскрізних перевірок. Запуск: npm run test:e2e (API має працювати).
// Створює тимчасових користувачів *@e2e.local і видаляє їх наприкінці.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import pg from 'pg';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
export const API = `${process.env.API_URL || 'http://localhost:4000'}/api`;
export const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
export const people = {};

/** Кожен «пристрій» має власну адресу, щоб обмеження частоти не змішували різні перевірки */
const ip = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

export async function person(key, role = 'user') {
  const token = randomBytes(32).toString('base64url');
  const email = `${key.toLowerCase()}-${randomUUID()}@e2e.local`;
  const { rows: [{ id }] } = await db.query('insert into users (email, name, role, email_verified_at) values ($1, $2, $3, now()) returning id', [email, key, role]);
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [createHash('sha256').update(token).digest('hex'), id]);
  return (people[key] = { id, token, email, ip: ip() });
}
export async function call(who, method, path, body, headers = {}) {
  const res = await fetch(`${API}/${path}`, { method, headers: { 'x-forwarded-for': who ? people[who].ip : ip(), ...(who && { cookie: `bc_session=${people[who].token}` }), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
  const text = await res.text();
  let data = text; try { data = JSON.parse(text); } catch { /* CSV */ }
  return { status: res.status, data };
}
export const L = (uk, en = '') => ({ uk, en });
export const day = 86_400_000;
export const profile = (name) => ({ name, description: L('Опис'), website: '', contactEmail: '', contactPhone: '' });
export async function eventDraft(patch = {}) {
  const { data: categories } = await call(null, 'GET', 'catalog/categories');
  return {
    title: L('Перевірочна подія', 'Test event'), summary: L('Коротко'), description: L('Достатньо довгий опис події, щоб пройти перевірку перед публікацією.'), terms: L(''), program: [], speakers: [],
    categoryId: categories[0].id, startsAt: new Date(Date.now() + 5 * day).toISOString(), endsAt: new Date(Date.now() + 5 * day + 7_200_000).toISOString(), format: 'online', cityId: null, venue: L(''), address: L(''),
    onlineUrl: 'https://meet.example.com/secret', language: 'uk', ageLimit: 0, capacity: 3, price: 0, tags: ['Тест'], image: '', imageAlt: L(''), submit: true, ...patch,
  };
}
/** Створює та одразу публікує подію */
export async function publish(owner, patch) {
  const { data, status } = await call(owner, 'POST', 'organizer/events', await eventDraft(patch));
  if (status !== 201) throw new Error(JSON.stringify(data));
  await call('admin', 'POST', `admin/events/${data.id}/approve`);
  return data;
}
export const cleanup = async () => { await db.query("delete from outbox where to_email like '%@e2e.local'"); await db.query("delete from users where email like '%@e2e.local'"); await db.end(); };
export const mails = async (email, subject) => (await db.query('select * from outbox where to_email = $1 and subject ilike $2 order by id', [email, `%${subject}%`])).rows;
