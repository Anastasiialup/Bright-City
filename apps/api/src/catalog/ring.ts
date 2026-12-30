/** Скільки посилань показувати залежно від розміру категорії (ТЗ, розділ 6.10). */
export function ringSize(total: number): number {
  if (total >= 9) return 4;
  if (total >= 7) return 3;
  if (total >= 5) return 2;
  return total >= 2 ? 1 : 0;
}

/** Наступні події «по кільцю»: після останньої йде перша. Взаємних посилань немає, крім пари. */
export function ringNext<T extends { id: string }>(items: T[], id: string): T[] {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return items.slice(0, ringSize(items.length + 1));
  return Array.from({ length: ringSize(items.length) }, (_, step) => items[(index + step + 1) % items.length]);
}
