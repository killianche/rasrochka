// Строки графика из договора покупателя: статус строки — из базы
// (app_contract_recalc), «ближайший» — первая неоплаченная; факты героя договора.
import type { ScheduleItem } from "@rasrochka/ui-native";
import type { MyContract } from "@/api/queries";
import { day } from "@/format";

export function scheduleItems(c: MyContract): ScheduleItem[] {
  const next = c.schedule.find((r) => r.paidKop + r.waivedKop < r.amountKop);
  return c.schedule.map((r) => {
    const closed = r.paidKop + r.waivedKop >= r.amountKop;
    const status: ScheduleItem["status"] = closed
      ? "paid"
      : r.status === "overdue"
        ? "overdue"
        : r === next
          ? "next"
          : r.paidKop > 0
            ? "partial"
            : "future";
    // Сумма строки — сколько платить: списанное магазином в неё не входит (как в кабинете).
    return {
      key: String(r.seq),
      date: day(r.dueDate),
      amountKop: BigInt(r.amountKop - r.waivedKop),
      status,
      ...(r.paidKop > 0 && !closed ? { paidKop: BigInt(r.paidKop) } : {}),
      ...(r.waivedKop > 0 ? { waivedKop: BigInt(r.waivedKop) } : {}),
    };
  });
}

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
