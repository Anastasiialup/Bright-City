// Нові можливості: види квитків, переказ на картку, серії, підписки, нагадування, помічники, видалення акаунта.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { call, cleanup, day, db, eventDraft, L, mails, people, person, profile, publish } from './helpers.mjs';

before(async () => {
  await db.connect();
  for (const [key, role] of [['admin', 'admin'], ['owner'], ['helper'], ['ann'], ['bob'], ['cat'], ['dan'], ['eve']]) await person(key, role);
  assert.equal((await call('owner', 'PUT', 'organizer/profile', profile('Е2Е зростання'))).status, 200);
});
after(cleanup);
const jobs = () => call(null, 'POST', 'jobs/run', undefined, { 'x-revalidate-secret': process.env.REVALIDATE_SECRET });
const types = [{ name: L('Стандарт'), price: 300, capacity: 2 }, { name: L('Студент'), price: 200, capacity: null }];

test('кілька квитків різних видів, переказ на картку, підтвердження організатором', async () => {
  const event = await publish('owner', { capacity: 5, ticketTypes: types });
  assert.equal(event.price, 200, 'у списках показуємо найнижчу ціну');
  const { data: page } = await call(null, 'GET', `catalog/resolve/${event.slug}`);
  const [standard, student] = page.event.ticketTypes;
  assert.ok(!JSON.stringify(page).includes('payout'), 'картки немає в публічній відповіді');

  assert.equal((await call('ann', 'POST', `events/${event.id}/registration`, {})).data.fields.items, 'required');
  assert.equal((await call('ann', 'POST', `events/${event.id}/registration`, { items: [{ typeId: standard.id, quantity: 6 }] })).data.code, 'too_many_tickets');
  assert.equal((await call('ann', 'POST', `events/${event.id}/registration`, { items: [{ typeId: standard.id, quantity: -1 }] })).status, 400);
  const { data: order } = await call('ann', 'POST', `events/${event.id}/registration`, { items: [{ typeId: standard.id, quantity: 2 }, { typeId: student.id, quantity: 1 }], names: ['Анна', 'Марко', ''], amount: 1 });
  assert.equal(order.code, 'validation', 'сума від браузера не приймається взагалі');
  const { data: ok } = await call('ann', 'POST', `events/${event.id}/registration`, { items: [{ typeId: standard.id, quantity: 2 }, { typeId: student.id, quantity: 1 }], names: ['Анна', 'Марко', ''] });
  assert.equal(ok.status, 'awaiting');

  let { data: view } = await call('ann', 'GET', `me/orders/${ok.code}`);
  assert.equal(view.amount, 800); assert.equal(view.payTo.test, true); assert.equal(view.payTo.card[0], '0');
  assert.deepEqual(view.tickets.map((t) => t.holder), ['Анна', 'Марко', 'ann'].sort((a, b) => view.tickets.findIndex((t) => t.holder === a) - view.tickets.findIndex((t) => t.holder === b)));
  assert.ok(view.tickets.every((t) => t.code === ''), 'до оплати QR-кодів немає'); assert.equal(view.event.onlineUrl, '');

  assert.equal((await call('bob', 'POST', `events/${event.id}/registration`, { items: [{ typeId: standard.id, quantity: 1 }] })).data.status, 'waitlist', 'стандартні скінчилися');
  assert.equal((await call('bob', 'POST', `me/orders/${ok.code}/paid`, {})).status, 404, 'чуже замовлення недосяжне');
  assert.equal((await call('ann', 'POST', `organizer/events/${event.id}/orders/${ok.code}`, { paid: true })).status, 403, 'покупець не може сам підтвердити оплату');
  assert.equal((await call('ann', 'POST', `me/orders/${ok.code}/paid`, { note: '•1234' })).status, 201);
  assert.equal((await call('owner', 'POST', `organizer/events/${event.id}/orders/${ok.code}`, { paid: true })).status, 201);
  assert.equal((await call('owner', 'POST', `organizer/events/${event.id}/orders/${ok.code}`, { paid: true })).data.code, 'order_closed');
  ({ data: view } = await call('ann', 'GET', `me/orders/${ok.code}`));
  assert.equal(new Set(view.tickets.map((t) => t.code)).size, 3); assert.equal(view.payTo, null);
  assert.equal((await mails(people.ann.email, 'Ваш квиток')).length, 1);

  assert.equal((await call('ann', 'DELETE', `events/${event.id}/registration`)).status, 200);
  const state = (await call('bob', 'GET', `events/${event.id}/state`)).data;
  assert.equal(state.registration.status, 'awaiting', 'черга рухається, але платити все одно треба'); assert.equal(state.taken, 1);
  assert.equal((await mails(people.owner.email, 'Поверніть кошти')).length, 1);
});

test('неоплачене замовлення звільняє місце за розкладом', async () => {
  const event = await publish('owner', { capacity: 1, price: 100 });
  const { data } = await call('ann', 'POST', `events/${event.id}/registration`, {});
  assert.equal((await call('cat', 'POST', `events/${event.id}/registration`, {})).data.status, 'waitlist');
  await db.query("update registrations set hold_until = now() - interval '1 minute' where code = $1", [data.code]);
  assert.equal((await jobs()).status, 200);
  assert.equal((await call('ann', 'GET', `events/${event.id}/state`)).data.registration, null);
  assert.equal((await call('cat', 'GET', `events/${event.id}/state`)).data.registration.status, 'awaiting');
  assert.equal((await mails(people.ann.email, 'Час на оплату')).length, 1);
});

test('гонка за квитки: види й кількості ніколи не перевищують ліміт', async () => {
  const event = await publish('owner', { capacity: 7, ticketTypes: [{ name: L('А'), price: 0, capacity: 4 }, { name: L('Б'), price: 0, capacity: null }] });
  const [a, b] = (await call(null, 'GET', `catalog/resolve/${event.slug}`)).data.event.ticketTypes;
  await Promise.all(['ann', 'bob', 'cat', 'dan', 'eve', 'helper'].map((who, i) => call(who, 'POST', `events/${event.id}/registration`, { items: [{ typeId: a.id, quantity: 1 + (i % 2) }, { typeId: b.id, quantity: 1 }] })));
  const { rows: [r] } = await db.query("select (select taken from events where id = $1) taken, (select taken from ticket_types where id = $2) a, (select count(*)::int from tickets t join registrations r on r.id = t.registration_id where r.event_id = $1 and r.status = 'confirmed') real", [event.id, a.id]);
  assert.ok(r.taken <= 7 && r.a <= 4); assert.equal(r.taken, r.real);
});

test('щотижнева серія: спільна публікація, одна картка в каталозі, зміни для всіх дат', async () => {
  const event = await publish('owner', { title: L('Серійна перевірка'), repeat: { every: 'week', count: 4 }, capacity: 10 });
  const { rows } = await db.query('select id, slug, status, starts_at from events where series_id = $1 order by starts_at', [event.seriesId]);
  assert.equal(rows.length, 4); assert.ok(rows.every((row) => row.status === 'published')); assert.equal(new Set(rows.map((row) => row.slug)).size, 4);
  const { data } = await call(null, 'GET', `catalog/events?q=${encodeURIComponent('Серійна')}`);
  assert.equal(data.total, 1); assert.equal(data.items[0].moreDates, 3);
  const draft = await eventDraft({ title: L('Серійна перевірка'), startsAt: event.startsAt, endsAt: event.endsAt, capacity: 25, series: true });
  assert.equal((await call('owner', 'PUT', `organizer/events/${event.id}`, draft)).status, 200);
  assert.equal((await db.query('select count(*)::int n from events where series_id = $1 and capacity = 25', [event.seriesId])).rows[0].n, 4);
  assert.equal((await call('owner', 'POST', `organizer/events/${event.id}/cancel`, { series: true })).data.dates, 4);
});

test('нова адреса сторінки: стара перенаправляє, чужу зайняти не можна', async () => {
  const event = await publish('owner', { title: L('Стара адреса') });
  const slug = `nova-${event.id.slice(0, 8)}`;
  const draft = await eventDraft({ title: L('Стара адреса'), slug });
  assert.equal((await call('owner', 'PUT', `organizer/events/${event.id}`, draft)).status, 200);
  assert.deepEqual((await call(null, 'GET', `catalog/resolve/${event.slug}`)).data, { type: 'redirect', slug });
  const other = await publish('owner', { title: L('Інша') });
  for (const taken of [slug, event.slug, 'music']) assert.equal((await call('owner', 'PUT', `organizer/events/${other.id}`, { ...draft, slug: taken })).data.fields?.slug, 'taken', taken);
});

test('підписка на організатора дає один лист із новинками на день', async () => {
  const { slug } = (await call('owner', 'GET', 'auth/me')).data.organizer;
  assert.deepEqual((await call('dan', 'PUT', 'me/follows', { kind: 'organizer', slug })).data, { following: true });
  await publish('owner', { title: L('Новинка для підписника') });
  await db.query("delete from job_state where key = 'digest'");
  await jobs(); await jobs();
  const sent = await mails(people.dan.email, 'Нові події');
  const hour = Number(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Kiev' }).slice(11, 13));
  assert.equal(sent.length, hour >= 10 ? 1 : 0);
});

test('нагадування за добу та за дві години приходять рівно раз', async () => {
  const event = await publish('owner', { capacity: 5 });
  await call('eve', 'POST', `events/${event.id}/registration`, {});
  await db.query("update registrations set joined_at = now() - interval '3 days' where event_id = $1", [event.id]);
  await db.query("update events set starts_at = now() + interval '20 hours', ends_at = now() + interval '22 hours' where id = $1", [event.id]);
  await jobs(); await jobs();
  assert.equal((await mails(people.eve.email, 'Уже скоро')).length, 1);
  await db.query("update events set starts_at = now() + interval '2 hours', ends_at = now() + interval '4 hours' where id = $1", [event.id]);
  await jobs(); await jobs();
  assert.equal((await mails(people.eve.email, 'Сьогодні')).length, 1);
  const { rows: [{ mail_token }] } = await db.query('select mail_token from users where id = $1', [people.eve.id]);
  assert.equal((await call(null, 'POST', `content/unsubscribe?kind=reminders&token=${mail_token}`)).status, 200);
  assert.equal((await call('eve', 'GET', 'auth/me')).data.reminders, false);
});

test('рекомендації враховують обрані теми', async () => {
  assert.equal((await call('cat', 'PATCH', 'auth/me', { name: 'Катя', locale: 'uk', interests: ['music'] })).status, 200);
  const event = await publish('owner', { title: L('Музика для Каті') });
  const { data } = await call('cat', 'GET', 'me/recommended');
  assert.ok(data.tuned); assert.ok(data.items.length > 0 && data.items.length <= 6); assert.ok(event.id);
});

test('помічник може лише сканувати, і лише на подіях свого організатора', async () => {
  const event = await publish('owner', { capacity: 5 });
  await call('ann', 'POST', `events/${event.id}/registration`, {});
  const { rows: [{ code }] } = await db.query('select t.code from tickets t join registrations r on r.id = t.registration_id where r.event_id = $1', [event.id]);
  assert.equal((await call('helper', 'POST', `checkin/${code}`)).status, 403);
  assert.equal((await call('owner', 'POST', 'organizer/staff', { email: people.helper.email })).status, 201);
  // Токен є лише в листі. Підставляємо власний, щоб перевірити прийняття запрошення.
  const { createHash } = await import('node:crypto');
  const token = 'e2e-invite-token-0123456789';
  await db.query('update staff_invites set token_hash = $1 where email = $2', [createHash('sha256').update(token).digest('hex'), people.helper.email]);
  assert.equal((await call('bob', 'POST', 'organizer/staff/accept', { token })).data.code, 'invite_other_email');
  assert.equal((await call('helper', 'POST', 'organizer/staff/accept', { token })).status, 201);
  assert.equal((await call('helper', 'POST', `checkin/${code}`)).data.result, 'accepted');
  assert.equal((await call('helper', 'GET', `organizer/events/${event.id}/participants`)).status, 403);
  assert.equal((await call('owner', 'DELETE', 'organizer/staff', { email: people.helper.email })).status, 200);
  assert.equal((await call('helper', 'POST', `checkin/${code}`)).status, 403);
});

test('платне просування вмикає лише адміністратор', async () => {
  const event = await publish('owner', {});
  const { data: ad } = await call('owner', 'POST', `organizer/events/${event.id}/promotions`, { plan: 'top' });
  await call('owner', 'POST', `organizer/promotions/${ad.id}/paid`);
  assert.equal((await call('owner', 'POST', `admin/promotions/${ad.id}`, { status: 'active' })).status, 403);
  assert.equal((await call('admin', 'POST', `admin/promotions/${ad.id}`, { status: 'active' })).status, 201);
  const { data } = await call(null, 'GET', `catalog/events?q=${encodeURIComponent('Перевірочна')}`);
  assert.equal(data.items[0].id, event.id); assert.equal(data.items[0].promoted, true);
});

test('розсилка: подвійне підтвердження й одне надсилання', async () => {
  const email = `news-${Date.now()}@e2e.local`;
  await call(null, 'POST', 'content/subscribe', { email, locale: 'uk' });
  const { data: letter } = await call('admin', 'POST', 'admin/newsletters', { subject: L('Добірка тижня'), body: L('Привіт!\n\nОсь що нового.') });
  const { rows: [{ token }] } = await db.query('select token from subscribers where email = $1', [email]);
  assert.equal((await call(null, 'POST', 'content/subscribe/confirm', { kind: 'confirm', token })).status, 201);
  const results = await Promise.all([1, 2].map(() => call('admin', 'POST', `admin/newsletters/${letter.id}/send`)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await mails(email, 'Добірка тижня')).length, 1);
  await call(null, 'POST', `content/unsubscribe?kind=news&token=${token}`);
  assert.equal((await db.query('select 1 from subscribers where email = $1', [email])).rows.length, 0);
  await db.query('delete from newsletters where id = $1', [letter.id]);
});

test('блокування ховає організатора з усіма подіями й повертає після розблокування', async () => {
  const event = await publish('owner', { title: L('Зникне разом із власником') });
  const { slug } = (await call('owner', 'GET', 'auth/me')).data.organizer;
  await call('admin', 'PATCH', `admin/users/${people.owner.id}/blocked`, { value: true });
  assert.equal((await call(null, 'GET', `catalog/resolve/${event.slug}`)).status, 404);
  assert.equal((await call(null, 'GET', `catalog/organizers/${slug}`)).status, 404);
  assert.equal((await call(null, 'GET', `catalog/events?organizer=${slug}`)).data.total, 0);
  assert.ok(!JSON.stringify((await call(null, 'GET', 'catalog/sitemap')).data).includes(event.slug));
  assert.equal((await call('bob', 'POST', `events/${event.id}/registration`, {})).status, 404);
  await call('admin', 'PATCH', `admin/users/${people.owner.id}/blocked`, { value: false });
  assert.equal((await call(null, 'GET', `catalog/resolve/${event.slug}`)).status, 200);
  await person('owner2'); // сеанси власника закрито, далі він не потрібен
});

test('видалення акаунта повертає місце й стирає дані', async () => {
  const host = await person('host');
  await call('host', 'PUT', 'organizer/profile', profile('Е2Е господар'));
  const event = await publish('host', { capacity: 1 });
  await person('leaver');
  await call('leaver', 'POST', `events/${event.id}/registration`, {});
  await call('dan', 'POST', `events/${event.id}/registration`, {});
  assert.equal((await call('leaver', 'DELETE', 'auth/me', { confirm: 'не та пошта' })).data.fields.confirm, 'wrong');
  assert.equal((await call('leaver', 'DELETE', 'auth/me', { confirm: people.leaver.email })).status, 200);
  assert.equal((await db.query('select 1 from users where id = $1', [people.leaver.id])).rows.length, 0);
  assert.equal((await call('dan', 'GET', `events/${event.id}/state`)).data.registration.status, 'confirmed');
  assert.equal((await call('host', 'DELETE', 'auth/me', { confirm: host.email })).data.code, 'has_events');
});
