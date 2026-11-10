// Строки графика из договора покупателя: статус строки — из базы
// (app_contract_recalc), «ближайший» — первая неоплаченная.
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
