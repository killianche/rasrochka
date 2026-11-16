// Последняя оплата человека по всем его договорам (FINANCE.md §1.1: дата и сумма
// последних принятых денег). Одна функция для «Сегодня» и «Покупателей» — чтобы
// оба экрана показывали одно и то же (разбор «Сейфа» 5а–5б).

export interface LastPaid {
  /** Самый поздний день оплаты по договорам; не платил — null. */
  on: string | null;
  /** Сколько принесли в тот день по всем договорам; не платил — null. */
  kop: number | null;
}

export function lastPaidOf(
  rows: readonly { lastPaidOn: string | null; lastPaidKop: number | null }[],
): LastPaid {
  let on: string | null = null;
  for (const r of rows)
    if (r.lastPaidOn !== null && (on === null || r.lastPaidOn > on)) on = r.lastPaidOn;
  if (on === null) return { on: null, kop: null };
  const kop = rows.reduce((s, r) => (r.lastPaidOn === on ? s + (r.lastPaidKop ?? 0) : s), 0);
  return { on, kop };
}
