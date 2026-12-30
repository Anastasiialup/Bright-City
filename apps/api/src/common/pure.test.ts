import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ringNext, ringSize } from '../catalog/ring.js';
import { checkTotp, newTotpSecret, totp } from '../auth/totp.js';
import { fill, TEMPLATES, unknownVars, type TemplateKey } from '../mail/templates.js';
import { fromKyiv, shift, toKyiv } from './kyiv.js';
import { validCard } from './luhn.js';
import { slugify } from './slug.js';

test('slugify транслітерує українську', () => {
  assert.equal(slugify('Щоденник Юрія: їжа й музика!'), 'shchodennyk-yuriia-yizha-y-muzyka');
  assert.equal(slugify('Згорани, Ґанок, об’єкт'), 'zghorany-ganok-obiekt');
  assert.equal(slugify('Data Science  Meetup_2026'), 'data-science-meetup-2026');
  assert.equal(slugify('!!!'), '');
});

test('перелінковка йде по кільцю, як у ТЗ', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ id: String(i + 1) }));
  const next = (id: string) => ringNext(items, id).map((item) => item.id).join();
  assert.equal(next('1'), '2,3,4,5');
  assert.equal(next('6'), '7,8,9,1');
  assert.equal(next('9'), '1,2,3,4');
  assert.deepEqual([1, 2, 4, 6, 8, 9].map(ringSize), [0, 1, 1, 2, 3, 4]);
});

test('взаємних посилань немає для будь-якого розміру категорії від трьох подій', () => {
  for (let n = 3; n <= 20; n++) {
    const items = Array.from({ length: n }, (_, i) => ({ id: String(i) }));
    for (const a of items) for (const b of ringNext(items, a.id)) {
      assert.ok(!ringNext(items, b.id).some((c) => c.id === a.id), `${n}: ${a.id} і ${b.id}`);
    }
  }
});

test('TOTP збігається з прикладами RFC 6238', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totp(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totp(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(checkTotp(secret, '287082', 59_000), 1);
  assert.equal(checkTotp(secret, '287082', 200_000), null);
  assert.match(newTotpSecret(), /^[A-Z2-7]{32}$/);
});

test('повтори зберігають київський час попри переведення годинника', () => {
  const start = fromKyiv('2027-03-18', '19:00');
  assert.equal(start.toISOString(), '2027-03-18T17:00:00.000Z');
  const later = shift(start, 'week', 2);
  assert.deepEqual(toKyiv(later), { day: '2027-04-01', time: '19:00:00' });
  assert.equal(later.toISOString(), '2027-04-01T16:00:00.000Z');
  assert.equal(toKyiv(shift(fromKyiv('2027-01-31', '10:00'), 'month', 1)).day, '2027-02-28');
  assert.equal(toKyiv(shift(fromKyiv('2027-01-31', '10:00'), 'month', 2)).day, '2027-03-31');
});

test('картки та шаблони листів', () => {
  assert.ok(validCard('4242424242424242'));
  assert.ok(!validCard('4242424242424241') && !validCard('0000111122223333'));
  assert.equal(fill('A {{x}}\n\n{{no}}\n\nB', { x: '1' }), 'A 1\n\nB');
  assert.equal(fill('{{constructor}}', {}), '');
  for (const key of Object.keys(TEMPLATES) as TemplateKey[]) for (const l of ['uk', 'en'] as const) assert.deepEqual(unknownVars(key, TEMPLATES[key][l]), [], key);
});
