// Герой договора «Осталось» — что в нём показать (13.11.2026, правки в одном
// месте): одна функция на договор покупателя (apps/client/app/contract/[id]),
// приложения магазина (apps/business/src/contract-card.tsx) и кабинета
// (apps/web/src/features/contracts/contract-card-page.tsx). Вид у каждого свой
// (чип или красная плашка просрочки, «из …» справа), цифры и подписи — отсюда.
//
// «Оплачено» — с принятым первым взносом (D-103), «из» — взнос и график без
// списанного магазином (его платить не нужно). «Следующий платёж» — nextDueRow
// (как выделенная часть ленты и строка графика); «в месяц …» — когда к оплате
// не столько, сколько обычно в месяц (12.11.2026, голос владельца).
import { formatRub, monthlyKop, nextDueRow, paymentRibbon, type RibbonPart } from "@rasrochka/core";
import { daysBetween } from "@rasrochka/rules";
import { capitalize, formatDateNear, t } from "@rasrochka/texts";
import type { Audience } from "./audience";

const K = t.contracts.card;
const rub = (kop: number) => formatRub(BigInt(kop));

export interface HeroRow {
  dueDate: string;
  amountKop: number;
  paidKop: number;
  waivedKop: number;
  /** paid | due | overdue | upcoming | partial — считает база. */
  status: string;
  /** Остаток строки от сервера; нет — сумма − оплачено − списано. */
  openKop?: number;
}

export interface ContractHeroInput<R extends HeroRow = HeroRow> {
  status: string;
  schedule: readonly R[];
  overdueKop: number;
  /** Принятый первый взнос (`downPaid`); нет — null. */
  down: { paidOn: string; amountKop: number } | null;
  /** Итоги графика от сервера (покупатель); нет — суммы строк графика. */
  totals?: { paidKop: number; totalKop: number; waivedKop: number };
}

export interface ContractHeroView {
  /** Оплачено со взносом. */
  paidKop: number;
  /** Всего к оплате: взнос + график − списано. */
  dueKop: number;
  /** Сумма строк графика (без взноса): 0 — ленты нет. */
  scheduleKop: number;
  /** «Оплачено 35 000 ₽ из 84 000 ₽». */
  paidLine: string;
  /** «из 84 000 ₽» — справа от «Осталось». */
  paidOf: string;
  /** Лента месяцев: по части на взнос и строку графика. */
  ribbon: RibbonPart[];
  /** Лента для диктора: «Оплачено … из …, Следующий платёж 5 декабря». */
  ribbonLabel: string;
  next: {
    dueDate: string;
    /** Место строки в графике (с 1) и сколько строк — «3-й из 6» в кабинете. */
    position: number;
    count: number;
    openKop: number;
    /** «5 декабря». */
    date: string;
    /** Что написать в подвале: дата; покупателю в день срока — «Сегодня». */
    when: string;
    /** «15 000 ₽». */
    amount: string;
    /** «в месяц 20 000 ₽» или null. */
    note: string | null;
  } | null;
  /** Просрочка действующего договора — с самой ранней просроченной строки. */
  overdue: {
    dueDate: string;
    days: number;
    kop: number;
    /** «Просрочено 15 дней». */
    title: string;
    /** «с 5 ноября». */
    since: string;
    amount: string;
  } | null;
}

export function contractHero<R extends HeroRow>(
  c: ContractHeroInput<R>,
  { today, audience }: { today: string; audience: Audience },
): ContractHeroView {
  const year = today.slice(0, 4);
  const sum = (pick: (r: R) => number) => c.schedule.reduce((s, r) => s + pick(r), 0);
  const scheduleKop = sum((r) => r.amountKop);
  const totals = c.totals ?? {
    paidKop: sum((r) => r.paidKop),
    totalKop: scheduleKop,
    waivedKop: sum((r) => r.waivedKop),
  };
  const downKop = c.down?.amountKop ?? 0;
  const paidKop = downKop + totals.paidKop;
  const dueKop = downKop + totals.totalKop - totals.waivedKop;
  const paidLine = K.heroPaid(rub(paidKop), rub(dueKop));

  const row = nextDueRow(c.schedule);
  const monthly = monthlyKop(c.schedule);
  let next: ContractHeroView["next"] = null;
  if (row) {
    const openKop = row.openKop ?? row.amountKop - row.paidKop - row.waivedKop;
    const date = formatDateNear(row.dueDate, year);
    next = {
      dueDate: row.dueDate,
      position: c.schedule.indexOf(row) + 1,
      count: c.schedule.length,
      openKop,
      date,
      when: audience === "buyer" && row.dueDate === today ? capitalize(t.buyer.due.today) : date,
      amount: rub(openKop),
      note: monthly !== null && openKop !== monthly ? K.heroNextMonthly(rub(monthly)) : null,
    };
  }

  const first =
    c.status === "active" && c.overdueKop > 0
      ? c.schedule.find((r) => r.status === "overdue")
      : undefined;
  const overdue: ContractHeroView["overdue"] = first
    ? {
        dueDate: first.dueDate,
        days: daysBetween(first.dueDate, today),
        kop: c.overdueKop,
        title: K.overdueTitle(daysBetween(first.dueDate, today)),
        since: K.overdueSince(formatDateNear(first.dueDate, year)),
        amount: rub(c.overdueKop),
      }
    : null;

  return {
    paidKop,
    dueKop,
    scheduleKop,
    paidLine,
    paidOf: K.heroPaidOf(rub(dueKop)),
    ribbon: paymentRibbon(c.schedule, c.down),
    ribbonLabel: [paidLine, next ? `${K.heroNext} ${next.date}` : null].filter(Boolean).join(", "),
    next,
    overdue,
  };
}
