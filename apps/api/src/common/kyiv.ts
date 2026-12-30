/** Робота з київським часом: переведення годинника не зсуває «щочетверга о 19:00». */
const ZONE = 'Europe/Kiev';
const wall = (ms: number) => Date.parse(`${new Date(ms).toLocaleString('sv-SE', { timeZone: ZONE }).replace(' ', 'T')}Z`);

/** «2027-01-07T19:00» за Києвом → момент часу */
export function fromKyiv(day: string, time: string): Date {
  const wanted = Date.parse(`${day}T${time.length === 5 ? `${time}:00` : time}Z`);
  let ms = wanted;
  for (let i = 0; i < 2; i++) ms += wanted - wall(ms);
  return new Date(ms);
}
export function toKyiv(date: Date) {
  const [day, time] = date.toLocaleString('sv-SE', { timeZone: ZONE }).split(' ');
  return { day, time };
}
export type Every = 'week' | 'two_weeks' | 'month';

/** n-та дата серії. 31 числа в коротшому місяці стає його останнім днем. */
export function shift(date: Date, every: Every, n: number): Date {
  const { day, time } = toKyiv(date);
  const [y, m, d] = day.split('-').map(Number);
  const target = every === 'month'
    ? new Date(Date.UTC(y, m - 1 + n, Math.min(d, new Date(Date.UTC(y, m + n, 0)).getUTCDate())))
    : new Date(Date.UTC(y, m - 1, d + n * (every === 'week' ? 7 : 14)));
  return fromKyiv(target.toISOString().slice(0, 10), time);
}
