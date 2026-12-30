// Спроби зламати сайт. Кожна має завершитися відмовою, а база лишитися цілою.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { API, call, cleanup, db, eventDraft, L, people, person, profile, publish } from './helpers.mjs';

let event;
before(async () => {
  await db.connect();
  for (const [key, role] of [['admin', 'admin'], ['owner'], ['mallory']]) await person(key, role);
  await call('owner', 'PUT', 'organizer/profile', profile('Е2Е захист'));
  event = await publish('owner', { capacity: 10 });
});
after(cleanup);

const INJECTIONS = [
  "' OR '1'='1", "'; DROP TABLE users; --", "1' UNION SELECT email, password_hash FROM users --", "admin'--", "\\'; SELECT pg_sleep(5); --",
  "%' AND 1=(SELECT 1 FROM pg_sleep(5)) AND '%'='", '" OR ""="', '$1', '{{constructor}}', '\u0000',
];

test('SQL-ін’єкції в усіх публічних параметрах', async () => {
  const total = (await call(null, 'GET', 'catalog/events')).data.total;
  const users = (await db.query('select count(*)::int n from users')).rows[0].n;
  for (const attack of INJECTIONS) {
    const q = encodeURIComponent(attack);
    for (const path of [`catalog/events?q=${q}`, `catalog/events?city=${q}`, `catalog/events?category=${q}`, `catalog/events?organizer=${q}`, `catalog/events?sort=${q}`, `catalog/events?tag=${q}`, `catalog/events?from=${q}`, `catalog/events?page=${q}`,
      `catalog/days?from=${q}&to=2027-01-01`, `catalog/categories?city=${q}`, `catalog/resolve/${q}`, `catalog/organizers/${q}`, `content/articles/${q}`, `events/${q}/state`]) {
      const started = Date.now();
      const { status, data } = await call(null, 'GET', path);
      assert.ok(status < 500, `${status} ${path}`); assert.ok(Date.now() - started < 3000, `затримка: ${path}`);
      assert.ok(!/syntax error|pg_|password_hash|select /i.test(JSON.stringify(data)), `витік: ${path}`);
      if (path.includes('?q=')) assert.ok(data.total === undefined || data.total < total || total === 0, `умову обійдено: ${attack}`);
    }
    const login = await call(null, 'POST', 'auth/login', { email: `${attack}@x.com`, password: attack });
    assert.ok([400, 401, 429].includes(login.status), String(login.status));
  }
  assert.equal((await db.query('select count(*)::int n from users')).rows[0].n, users);
});

test('ін’єкції від імені користувача та адміністратора теж безпечні', async () => {
  for (const attack of INJECTIONS.filter((value) => value !== '\u0000')) {
    const q = encodeURIComponent(attack);
    for (const [who, path] of [['mallory', `me/orders/${q}`], ['mallory', `checkin/${q}`], ['admin', `admin/users?q=${q}`], ['admin', `admin/events?status=all&q=${q}`], ['mallory', `me/following?kind=city&slug=${q}`]]) assert.ok((await call(who, 'GET', path)).status < 500, path);
    assert.equal((await call('mallory', 'PATCH', 'auth/me', { name: `X ${attack}`, locale: 'uk' })).status, 200);
    assert.equal((await db.query('select name from users where id = $1', [people.mallory.id])).rows[0].name, `X ${attack}`.trim());
  }
});

test('усі адреси адмінки й кабінету організатора закриті для сторонніх', async () => {
  const id = event.id;
  const admin = [['GET', 'stats'], ['GET', 'users'], ['GET', 'events'], ['GET', 'audit'], ['GET', 'messages'], ['GET', 'comments'], ['GET', 'articles'], ['GET', 'promotions'], ['GET', 'newsletters'], ['GET', 'templates'], ['GET', 'analytics'], ['GET', 'health'],
    ['POST', `events/${id}/approve`], ['POST', `events/${id}/reject`], ['PATCH', `events/${id}/featured`], ['PATCH', `users/${people.mallory.id}/role`], ['PATCH', `users/${people.admin.id}/blocked`], ['PUT', 'settings'], ['PUT', 'pages/home'],
    ['POST', 'cities'], ['POST', 'categories'], ['POST', 'articles'], ['POST', 'newsletters'], ['PUT', 'templates/reset'], ['DELETE', 'templates/reset'], ['DELETE', `cities/${id}`], ['DELETE', `comments/${id}`]];
  for (const [method, path] of admin) {
    assert.equal((await call(null, method, `admin/${path}`)).status, 401, `гість: ${method} ${path}`);
    for (const who of ['mallory', 'owner']) assert.equal((await call(who, method, `admin/${path}`, method === 'GET' ? undefined : { role: 'admin', value: true })).status, 403, `${who}: ${method} ${path}`);
  }
  for (const [method, path] of [['GET', `events/${id}`], ['PUT', `events/${id}`], ['POST', `events/${id}/cancel`], ['GET', `events/${id}/participants`], ['GET', `events/${id}/participants.csv`], ['POST', `events/${id}/message`], ['GET', 'staff'], ['GET', 'promotions']]) {
    assert.equal((await call(null, method, `organizer/${path}`)).status, 401); assert.equal((await call('mallory', method, `organizer/${path}`, method === 'GET' ? undefined : {})).status, 403, path);
  }
  for (const path of ['/ADMIN/users', '/admin//users', '/admin/users/', '/admin/%75sers', '/./admin/users', '/x/../admin/users']) {
    const res = await fetch(API + path, { headers: { cookie: `bc_session=${people.mallory.token}; bc_role=admin`, 'x-original-url': '/api/admin/users', 'x-forwarded-for': '127.0.0.1' } });
    assert.ok([401, 403, 404].includes(res.status), `${path}: ${res.status}`);
  }
});

test('роль не можна підняти через профіль, реєстрацію чи подію', async () => {
  for (const body of [{ name: 'Mallory', locale: 'uk', role: 'admin' }, { name: 'Mallory', locale: 'uk', emailVerifiedAt: '2020-01-01' }]) assert.equal((await call('mallory', 'PATCH', 'auth/me', body)).status, 400);
  assert.equal((await call(null, 'POST', 'auth/register', { name: 'Xx', email: `r-${Date.now()}@e2e.local`, password: 'long-enough-1', locale: 'uk', role: 'admin' })).status, 400);
  assert.equal((await call('mallory', 'PATCH', 'auth/me', JSON.parse('{"name":"Mal","locale":"uk","__proto__":{"role":"admin"}}'))).status < 500, true);
  assert.equal((await db.query('select role from users where id = $1', [people.mallory.id])).rows[0].role, 'user');
  for (const patch of [{ status: 'published' }, { featured: true }, { featuredUntil: '2030-01-01' }, { taken: 0 }, { organizerId: event.id }]) assert.equal((await call('owner', 'POST', 'organizer/events', await eventDraft(patch))).status, 400, JSON.stringify(patch));
});

test('підроблені сеанси, чужий Origin і небезпечні адреси', async () => {
  for (const cookie of ['bc_session=', "bc_session=' OR 1=1--", 'bc_session=undefined', `bc_session=${'a'.repeat(5000)}`, 'bc_role=admin']) assert.equal((await fetch(`${API}/auth/me`, { headers: { cookie } })).status, 401);
  for (const origin of ['https://evil.example', 'null', 'http://localhost:3000.evil.example']) assert.equal((await call('owner', 'PUT', 'organizer/profile', profile('Зламано'), { origin })).status, 403);
  for (const website of ['javascript:alert(1)', 'data:text/html,x', '//evil.example']) assert.equal((await call('owner', 'PUT', 'organizer/profile', { ...profile('Е2Е захист'), website })).status, 400, website);
  for (const patch of [{ onlineUrl: 'javascript:alert(1)' }, { videoUrl: 'https://evil.example/watch?v=dQw4w9WgXcQ' }, { image: 'https://evil.example/a.webp' }, { image: '/uploads/../../.env' }, { gallery: [{ url: '/uploads/x.svg', alt: L('') }] }]) assert.equal((await call('owner', 'POST', 'organizer/events', await eventDraft(patch))).status, 400, JSON.stringify(patch));
});

test('завантаження: приймаємо лише справжні зображення', async () => {
  const upload = async (who, content, name, type) => {
    const form = new FormData(); form.append('file', new Blob([content], { type }), name);
    return (await fetch(`${API}/uploads`, { method: 'POST', headers: { cookie: `bc_session=${people[who].token}` }, body: form })).status;
  };
  assert.equal(await upload('mallory', 'x', 'a.png', 'image/png'), 403);
  for (const [content, name, type] of [['<?php system($_GET[0]);', 'shell.php', 'image/jpeg'], ['<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>', 'x.svg', 'image/svg+xml'], ['<html><script>1</script>', 'x.png', 'image/png']]) assert.equal(await upload('owner', content, name, type), 400, name);
  for (const path of ['../.env', '..%2f..%2f.env', '%2e%2e/%2e%2e/package.json', '....//.env']) assert.equal((await fetch(`${API.replace('/api', '')}/uploads/${path}`)).status, 404, path);
});

test('перебір пароля зупиняється, а сервісні адреси вимагають секрет', async () => {
  const email = 'nobody@e2e.local';
  const attempt = async (from) => (await call(null, 'POST', 'auth/login', { email, password: 'guess-1' }, { 'x-forwarded-for': from })).status;
  const oneAddress = []; for (let i = 0; i < 9; i++) oneAddress.push(await attempt('10.9.0.1'));
  assert.deepEqual(oneAddress, [...Array(8).fill(401), 429], 'з однієї адреси');
  const many = []; for (let i = 0; i < 40; i++) many.push(await attempt(`10.8.${i}.1`));
  assert.equal(many.at(-1), 429, 'з багатьох адрес');
  assert.equal((await call(null, 'POST', 'jobs/run')).status, 404);
  assert.equal((await call(null, 'POST', 'jobs/run', undefined, { 'x-revalidate-secret': 'wrong' })).status, 404);
  assert.equal((await call(null, 'POST', 'metrics/step', { name: 'registered' })).status, 400, 'лічильник записів не накрутити');
});

test('двоетапний вхід: без коду не пускає, код діє один раз', async () => {
  const { data: { secret } } = await call('mallory', 'POST', 'auth/2fa/setup');
  const code = (shift = 0) => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const key = Buffer.from([...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map((b) => parseInt(b, 2)));
    const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + shift));
    const hash = createHmac('sha1', key).update(counter).digest(); const at = hash[19] & 15;
    return String((hash.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
  };
  assert.equal((await call('mallory', 'POST', 'auth/2fa/enable', { code: '000000' })).status, 400);
  const used = code();
  assert.equal((await call('mallory', 'POST', 'auth/2fa/enable', { code: used })).status, 201);
  assert.equal((await call('mallory', 'GET', 'auth/me')).status, 401, 'старі сеанси закрито');
  const { rows: [row] } = await db.query('select totp_enabled_at, totp_step from users where id = $1', [people.mallory.id]);
  assert.ok(row.totp_enabled_at && row.totp_step > 0);
});
