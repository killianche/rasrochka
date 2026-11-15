// Синхронизация снимка и Live Activity с мостом (D-138): снимок пишется,
// только когда изменилось содержание; Live Activity — когда изменился план дня.
import type { WidgetBridge } from "./bridge";
import { paymentDayPlan, sameSnapshot, type WidgetSnapshot } from "./snapshot";

export interface WidgetSyncer {
  /** null — вышли из приложения: снимок стереть, Live Activity закончить. */
  apply(snapshot: WidgetSnapshot | null, today: string): void;
}

export function createWidgetSyncer(bridge: WidgetBridge): WidgetSyncer {
  // undefined — ещё не писали за этот запуск: первый раз пишем всегда (и
  // стираем снимок или активность, оставшиеся от прошлой сессии).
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
      if (planKey === lastPlan) return;
      lastPlan = planKey;
      bridge.activitySync(plan?.key ?? null, plan ? JSON.stringify(plan.content) : null);
    },
  };
}
