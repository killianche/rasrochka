// Приложение магазина (цикл 13, E0.7). Вкладки, их порядок и права — в карте
// окон (screens/business.ts → BUSINESS_TABS), иконки — icons.ts.

/** Сумма по умолчанию в «Принять» (кабинет и приложение): к оплате сейчас, не больше остатка. */
export function acceptDefaultKop(dueKop: number, remainingKop: number): number {
  return Math.min(dueKop || remainingKop, remainingKop);
}
