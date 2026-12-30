import { config } from '../config.js';
import type { Organizer } from '../db/schema.js';

export type PayTo = { card: string; holder: string; bank: string; test: boolean };

/** Номер починається з 0, тому не може належати справжній картці. */
const TEST: PayTo = { card: '0000111122223333', holder: 'ТЕСТОВИЙ ОТРИМУВАЧ', bank: 'Тестовий банк', test: true };

/** Куди переказувати за квиток. null: приймати оплату поки нікуди. */
export function organizerCard(organizer: Pick<Organizer, 'payoutCard' | 'payoutHolder' | 'payoutBank'>): PayTo | null {
  if (config.payments.mode !== 'live') return TEST;
  return organizer.payoutCard ? { card: organizer.payoutCard, holder: organizer.payoutHolder, bank: organizer.payoutBank, test: false } : null;
}
export function platformCard(): PayTo | null {
  if (config.payments.mode !== 'live') return TEST;
  const { card, holder, bank } = config.payments;
  return card ? { card, holder, bank, test: false } : null;
}

/** Платне просування. Змінити ціни чи строки можна тут. */
export const PLANS = {
  home: { price: 300, days: 7 },
  top: { price: 150, days: 3 },
} as const;
export type Plan = keyof typeof PLANS;
export const HOLD_HOURS = 24;
