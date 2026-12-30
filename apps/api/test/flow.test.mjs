// Базовий сценарій: модерація, гонка за місця, черга, вхід за QR, права.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { call, cleanup, db, eventDraft, L, people, person, profile } from './helpers.mjs';

let eventId; let slug; let draft;

before(async () => {
  await db.connect();
  for (const [key, role] of [['admin', 'admin'], ['owner'], ['rival'], ...Array.from({ length: 12 }, (_, i) => [`guest${i}`])]) await person(key, role);
});
after(cleanup);

test('організатор створює подію, а публікує її лише адміністратор', async () => {
  assert.equal((await call('owner', 'GET', 'organizer/events')).status, 403);
  assert.equal((await call('owner', 'PUT', 'organizer/profile', profile('Е2Е студія'))).status, 200);
  assert.equal((await call('rival', 'PUT', 'organizer/profile', profile('Е2Е суперник'))).status, 200);
  draft = await eventDraft();
  const bad = await call('owner', 'POST', 'organizer/events', { ...draft, endsAt: draft.startsAt });
  assert.equal(bad.data.fields.endsAt, 'beforeStart');
  const nowhere = await call('owner', 'POST', 'organizer/events', { ...draft, format: 'offline' });
  assert.equal(nowhere.data.fields.cityId, 'required');
  const created = await call('owner', 'POST', 'organizer/events', { ...draft, seo: { uk: { title: 'hack' } } });
  assert.equal(created.status, 201); assert.equal(created.data.status, 'pending'); assert.deepEqual(created.data.seo, {});
  ({ id: eventId, slug } = created.data);
  assert.equal((await call(null, 'GET', `catalog/resolve/${slug}`)).status, 404, 'неперевірена подія прихована');
  assert.equal((await call('guest0', 'POST', `events/${eventId}/registration`)).status, 404);
  assert.equal((await call('owner', 'POST', `admin/events/${eventId}/approve`)).status, 403);
  assert.equal((await call('admin', 'POST', `admin/events/${eventId}/approve`)).status, 201);
  const pub = await call(null, 'GET', `catalog/resolve/${slug}`);
  assert.equal(pub.data.type, 'event');
  assert.ok(!JSON.stringify(pub.data).includes('secret'), 'посилання на трансляцію не видно публічно');
});

test('12 одночасних записів на 3 місця: рівно 3 квитки, решта в черзі', async () => {
  assert.equal((await call(null, 'POST', `events/${eventId}/registration`)).status, 401);
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => call(`guest${i}`, 'POST', `events/${eventId}/registration`)));
  const count = (status) => results.filter((r) => r.data.status === status).length;
  assert.equal(count('confirmed'), 3); assert.equal(count('waitlist'), 9);
  const again = await call('guest0', 'POST', `events/${eventId}/registration`);
  assert.equal(again.data.code, results[0].data.code, 'повторний запис не створює другого квитка');
  results.forEach((r, i) => Object.assign(people[`guest${i}`], r.data));
});

test('скасування віддає місце першому в черзі', async () => {
  const { rows: queue } = await db.query("select user_id from registrations where event_id = $1 and status = 'waitlist' order by joined_at limit 1", [eventId]);
  const holder = Object.keys(people).find((key) => people[key].status === 'confirmed');
  assert.equal((await call(holder, 'DELETE', `events/${eventId}/registration`)).status, 200);
  const { rows } = await db.query('select status from registrations where event_id = $1 and user_id = $2', [eventId, queue[0].user_id]);
  assert.equal(rows[0].status, 'confirmed');
  assert.equal((await call(null, 'GET', `events/${eventId}/state`)).data.taken, 3);
});

test('місткість не можна зробити меншою за кількість записів, а більша розбирає чергу', async () => {
  const smaller = await call('owner', 'PUT', `organizer/events/${eventId}`, { ...draft, capacity: 2 });
  assert.equal(smaller.data.fields.capacity, 'belowTaken');
  assert.equal((await call('owner', 'PUT', `organizer/events/${eventId}`, { ...draft, capacity: 5 })).status, 200);
  assert.equal((await call(null, 'GET', `events/${eventId}/state`)).data.taken, 5);
  const { rows } = await db.query('select status, edited_after_review from events where id = $1', [eventId]);
  assert.deepEqual(rows[0], { status: 'published', edited_after_review: true });
});

test('квиток бачить лише власник, а впускає лише організатор події, і лише раз', async () => {
  const { rows: [{ order_code, code, user_id }] } = await db.query("select r.code order_code, t.code, r.user_id from registrations r join tickets t on t.registration_id = r.id where event_id = $1 and status = 'confirmed' limit 1", [eventId]);
  const holder = Object.keys(people).find((key) => people[key].id === user_id);
  const other = Object.keys(people).find((key) => key.startsWith('guest') && key !== holder);
  assert.equal((await call(holder, 'GET', `me/orders/${order_code}`)).data.event.onlineUrl, draft.onlineUrl);
  assert.equal((await call(other, 'GET', `me/orders/${order_code}`)).status, 404);
  assert.equal((await call(holder, 'POST', `checkin/${code}`)).status, 403);
  assert.equal((await call('rival', 'POST', `checkin/${code}`)).status, 403);
  const scans = await Promise.all([call('owner', 'POST', `checkin/${code}`), call('owner', 'POST', `checkin/${code}`)]);
  assert.deepEqual(scans.map((s) => s.data.result).sort(), ['accepted', 'used']);
});

test('чужі події, CSRF і блокування', async () => {
  assert.equal((await call('rival', 'GET', `organizer/events/${eventId}/participants`)).status, 403);
  assert.equal((await call('rival', 'PUT', `organizer/events/${eventId}`, draft)).status, 403);
  assert.equal((await call('guest1', 'PUT', `events/${eventId}/saved`, undefined, { origin: 'https://evil.example' })).status, 403);
  assert.match((await call('owner', 'GET', `organizer/events/${eventId}/participants.csv`)).data, /guest\d/);
  assert.equal((await call('admin', 'PATCH', `admin/users/${people.rival.id}/blocked`, { value: true })).status, 200);
  assert.equal((await call('rival', 'GET', 'auth/me')).status, 401);
  assert.equal((await call('admin', 'PATCH', `admin/users/${people.admin.id}/blocked`, { value: true })).status, 409);
});

test('скасована подія закриває запис і зникає з каталогу', async () => {
  assert.equal((await call('owner', 'POST', `organizer/events/${eventId}/archive`)).data.code, 'cancel_first');
  assert.equal((await call('owner', 'POST', `organizer/events/${eventId}/cancel`)).status, 201);
  assert.equal((await call('guest5', 'POST', `events/${eventId}/registration`)).status, 404);
  assert.equal((await call(null, 'GET', `catalog/events?q=${encodeURIComponent('Перевірочна')}`)).data.total, 0);
});
