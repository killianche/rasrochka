// Деньги дня одним счётом — для героя «Сегодня» и карточки дня в листе
// «Все разделы»: пришло, ждём ещё, доля к плану дня (FINANCE.md §1.3, разбор 5а).
import type { Today } from "@/api/adapter";

export interface DayMoney {
  /** Принято − сторно, не ниже нуля (как итог дня и «Касса»). */
  receivedKop: number;
  /** Сумма платежей со сроком сегодня, ещё не принятых. */
  waitingKop: number;
  /** План дня — Σ платежей графика со сроком сегодня (оплаченных и нет), из API. */
  planKop: number;
  /** Доля пришедшего к плану, 0–100 (просрочка и взносы могут дать больше плана). */
  pct: number;
}

export function dayMoney(data: Today): DayMoney {
  const waitingKop = data.dueToday.reduce((s, r) => s + r.dueKop, 0);
  const receivedKop = Math.max(0, data.total.amountKop);
  const planKop = data.scheduledTodayKop;
  const pct = planKop > 0 ? Math.min(100, Math.round((receivedKop * 100) / planKop)) : 0;
  return { receivedKop, waitingKop, planKop, pct };
}
