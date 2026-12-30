/** Контрольна цифра картки (алгоритм Луна) */
export function validCard(value: string) {
  if (!/^[1-9]\d{15}$/.test(value)) return false;
  return [...value].reverse().reduce((sum, c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); return sum + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
}
