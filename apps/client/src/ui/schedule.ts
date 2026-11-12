// Строки графика договора покупателя (11.11.2026) — в виде общей строки
// платежа PaymentLine, как в «Платежах»: «Платёж 2 из 6», сумма к оплате
// (списанное магазином в неё не входит, как в кабинете), срок словом —
// «Оплачен», «Сегодня», «Через 5 дней», «Просрочка · 3 дня» (статус — из базы).
// Ниже — факты героя договора.
import { downPaid as downPaidOf, formatRub } from "@rasrochka/core";
import { type DueState, daysBetween, dueState } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { MyContract } from "@/api/queries";

export interface ScheduleLine {
  key: string;
  /** Срок «YYYY-MM-DD». */
  date: string;
  /** Сколько по строке платить: сумма − списано магазином. */
  amountKop: bigint;
  /** «Платёж 2 из 6». */
  title: string;
  /** Частичная оплата, списание, опоздание — строками. */
  subtitle: string | null;
  /** Срок; закрытая строка — "paid". */
  due: DueState | "paid";
}

export function scheduleLines(c: Pick<MyContract, "schedule">, today: string): ScheduleLine[] {
  const N = t.native.schedule;
  const total = c.schedule.length;
  return c.schedule.map((r) => {
    const amount = BigInt(r.amountKop) - BigInt(r.waivedKop);
    const closed = r.paidKop + r.waivedKop >= r.amountKop;
    const notes = [
      r.paidKop > 0 && !closed ? N.paidOf(formatRub(BigInt(r.paidKop)), formatRub(amount)) : "",
      r.waivedKop > 0 ? N.waived(formatRub(BigInt(r.waivedKop))) : "",
      closed && r.paidKop > 0 && (r.lateDays ?? 0) > 0 ? N.paidLate(r.lateDays ?? 0) : "",
    ].filter(Boolean);
    return {
      key: String(r.seq),
      date: r.dueDate,
      amountKop: amount,
      title: t.buyer.feed.installment(r.seq, total),
      subtitle: notes.length > 0 ? notes.join(" · ") : null,
      due: closed ? "paid" : rowDue(r, today),
    };
  });
}

/** Срок неоплаченной строки: просрочена по базе — дни от срока (как пилюля в графике). */
export function rowDue(r: { dueDate: string; status: string }, today: string): DueState {
  return dueState(
    r.dueDate,
    today,
    r.status === "overdue" ? Math.max(daysBetween(r.dueDate, today), 0) : null,
  );
}

/**
 * Первый взнос, принятый магазином при оформлении (голос владельца 11.11.2026:
 * «первый взнос должен быть показан» — в «Оплачено» героя и первой строкой графика).
 * Сумма — все принятые взносы, дата — самого раннего; не принят — null.
 */
export function downPaid(c: Pick<MyContract, "payments">) {
  return downPaidOf(c.payments);
}

/**
 * Два факта под «Осталось» (10.11.2026, как в кабинете): ближайший платёж с
 * сегодняшнего дня (просроченное — в чипе «Просрочка») и последний принятый
 * магазином платёж по графику — взнос уже виден в «Оплачено» и первой строкой
 * графика, второй раз его не повторяем (11.11.2026, «слишком много текста»).
 * Остаток строки — та же разница, что в графике выше.
 */
export function heroFacts(
  c: Pick<MyContract, "schedule" | "payments">,
  today: string,
): {
  next: { dueDate: string; openKop: number; rowKop: number } | null;
  last: { paidOn: string; amountKop: number } | null;
  monthlyKop: number | null;
} {
  const row = c.schedule.find((r) => r.paidKop + r.waivedKop < r.amountKop && r.dueDate >= today);
  let last: MyContract["payments"][number] | null = null;
  for (const p of c.payments) {
    if (p.status !== "confirmed" || p.kind === "down_payment") continue;
    if (
      !last ||
      p.paidOn > last.paidOn ||
      (p.paidOn === last.paidOn && p.createdAt > last.createdAt)
    )
      last = p;
  }
  return {
    next: row
      ? {
          dueDate: row.dueDate,
          openKop: row.amountKop - row.paidKop - row.waivedKop,
          rowKop: row.amountKop,
        }
      : null,
    last: last ? { paidOn: last.paidOn, amountKop: last.amountKop } : null,
    monthlyKop: monthlyKop(c.schedule),
  };
}

/**
 * Платёж в месяц (голос владельца 12.11.2026: «отдельно ежемесячный платёж»):
 * сумма, которая чаще всего стоит в графике — последняя строка бывает меньше
 * из-за округления. При равенстве — та, что раньше в графике (обычно первая
 * строка — обычный платёж, округление — в последней). Графика нет — null.
 */
export function monthlyKop(schedule: readonly { amountKop: number }[]): number | null {
  const counts = new Map<number, number>();
  for (const r of schedule) counts.set(r.amountKop, (counts.get(r.amountKop) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const [amount, count] of counts) {
    if (count > bestCount) {
      best = amount;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Части полосы героя — по платежу на часть (12.11.2026, «полосу разбить на
 * количество платежей»): принятый взнос первой частью, дальше строки графика —
 * закрытая доля строки (оплачено и списано магазином).
 */
export function paymentSegments(
  c: Pick<MyContract, "schedule">,
  downKop: number,
): { paidKop: bigint; totalKop: bigint; down?: boolean }[] {
  return [
    ...(downKop > 0 ? [{ paidKop: BigInt(downKop), totalKop: BigInt(downKop), down: true }] : []),
    ...c.schedule.map((r) => ({
      paidKop: BigInt(r.paidKop + r.waivedKop),
      totalKop: BigInt(r.amountKop),
    })),
  ];
}
