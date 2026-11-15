// Синхронизация снимка и Live Activity с мостом (D-138): снимок пишется,
// только когда изменилось содержание; Live Activity — по плану дня.
import type { WidgetBridge } from "./bridge";
import { type PaymentDayPlan, paymentDayPlan, sameSnapshot, type WidgetSnapshot } from "./snapshot";

/** Live Activity к плану: не нужна — конец; другой ключ — заново; тот же — обновить. */
export function syncPaymentDay(bridge: WidgetBridge, plan: PaymentDayPlan | null): void {
  const current = bridge.activityCurrent();
  if (!plan) {
    if (current !== null) bridge.activityEnd();
    return;
  }
  const content = JSON.stringify(plan.content);
  if (current === plan.key) {
    bridge.activityUpdate(content);
    return;
  }
  if (current !== null) bridge.activityEnd();
  bridge.activityStart(plan.key, content);
}

export interface WidgetSyncer {
  /** null — вышли из приложения: снимок стереть, Live Activity закончить. */
  apply(snapshot: WidgetSnapshot | null, today: string): void;
}

export function createWidgetSyncer(bridge: WidgetBridge): WidgetSyncer {
  // undefined — ещё не писали за этот запуск: первый раз пишем всегда.
  let last: WidgetSnapshot | null | undefined;
  let lastPlan: string | undefined;
  return {
    apply(snapshot, today) {
      if (last === undefined || !sameSnapshot(last, snapshot)) {
        bridge.write(snapshot ? JSON.stringify(snapshot) : null);
        last = snapshot;
      }
      const plan = paymentDayPlan(snapshot, today);
      const planKey = JSON.stringify(plan);
      // Тот же план и та же активность — ничего не трогаем.
      if (planKey === lastPlan && bridge.activityCurrent() === (plan?.key ?? null)) return;
      syncPaymentDay(bridge, plan);
      lastPlan = planKey;
    },
  };
}
