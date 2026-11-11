// Строки графика из договора покупателя — общий построитель ui-native
// (scheduleItemsFrom: статус из базы, «ближайший» — первая неоплаченная); факты героя договора.
import { type ScheduleItem, scheduleItemsFrom } from "@rasrochka/ui-native";
import type { MyContract } from "@/api/queries";

export const scheduleItems = (c: MyContract): ScheduleItem[] => scheduleItemsFrom(c.schedule);

/**
 * Два факта под «Осталось» (10.11.2026, как в кабинете): ближайший платёж с
 * сегодняшнего дня (просроченное — в чипе «Просрочка») и последний принятый
 * магазином платёж. Остаток строки — та же разница, что в графике выше.
 */
export function heroFacts(
  c: Pick<MyContract, "schedule" | "payments">,
  today: string,
): {
  next: { dueDate: string; openKop: number } | null;
  last: { paidOn: string; amountKop: number } | null;
} {
  const row = c.schedule.find((r) => r.paidKop + r.waivedKop < r.amountKop && r.dueDate >= today);
  let last: MyContract["payments"][number] | null = null;
  for (const p of c.payments) {
    if (p.status !== "confirmed") continue;
    if (
      !last ||
      p.paidOn > last.paidOn ||
      (p.paidOn === last.paidOn && p.createdAt > last.createdAt)
    )
      last = p;
  }
  return {
    next: row
      ? { dueDate: row.dueDate, openKop: row.amountKop - row.paidKop - row.waivedKop }
      : null,
    last: last ? { paidOn: last.paidOn, amountKop: last.amountKop } : null,
  };
}
