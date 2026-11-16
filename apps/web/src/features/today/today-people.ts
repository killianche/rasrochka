// «Сегодня» по людям (этап 4 «Сейфа», D-144, макет ux2/smes/1-today): API отдаёт
// договоры (просрочка, ждём сегодня) и кто заплатил сегодня; экран показывает
// людей — каждый ровно в одной группе:
//   • «Просрочено» — есть хоть один договор с просрочкой. Его договор «на сегодня»
//     (второй договор) — в той же карточке, суммой «сегодня» в раскрытой карточке:
//     звонить ему всё равно по просрочке, а «Принять» берёт оба;
//   • «Ждём сегодня» — просрочки нет, есть платёж со сроком сегодня (или в
//     льготные дни);
//   • «Уже заплатили» — заплатил сегодня и больше ничего сегодня не ждём. Кто
//     заплатил часть и ещё в стопке — там, с «принято сегодня» в карточке.
// Порядок «Просрочено» — как в «Ночном сейфе»: свежая просрочка сверху, самая
// давняя внизу (её карточка раскрыта). «Ждём сегодня» — порядок API (срок, номер).
import type { Today, TodayRow } from "@/api/adapter";
import { lastPaidOf } from "@/lib/last-paid";

export interface TodayPerson {
  personId: string;
  client: TodayRow["client"];
  /** Договоры человека: сначала с просрочкой (дольше — выше), потом ждём сегодня. */
  rows: TodayRow[];
  /** Σ просрочки по договорам. */
  overdueKop: number;
  /** Дни просрочки — максимум по договорам. */
  overdueDays: number;
  /** Σ сегодняшних платежей по договорам без просрочки. */
  todayKop: number;
  /** Принято от человека сегодня (заплатил часть, но ещё в стопке). */
  paidKop: number;
  /** Товары договоров (самый дорогой каждого), без повторов. */
  goods: string[];
  /** Раздел каталога первого товара (цвет карточки «Ждём сегодня»). */
  section: string | null;
  /** День последней оплаты — самый поздний по договорам; не платил — null. */
  lastPaidOn: string | null;
  /** Сколько принесли в тот день по всем договорам (lastPaidOf); не платил — null. */
  lastPaidKop: number | null;
  /**
   * Обещание оплатить (этап 7, payment_promises): шапка просрочки показывает его
   * вместо товара. API ещё нет — всегда null; место в модели оставлено.
   */
  promise: TodayPromise | null;
}

/** Обещание оплатить: до какого дня и сдержано ли (этап 7). */
export interface TodayPromise {
  date: string;
  broken: boolean;
}

export type PaidPerson = Today["paidToday"][number];

export interface TodayPeople {
  late: TodayPerson[];
  wait: TodayPerson[];
  paid: PaidPerson[];
  /** Σ просрочки людей стопки «Просрочено». */
  lateKop: number;
  /** Σ «ждём сегодня» людей стопки «Ждём сегодня». */
  waitKop: number;
  /** Σ «принято» строки «Уже заплатили». */
  paidKop: number;
}

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

function personOf(rows: TodayRow[], paidKop: number): TodayPerson {
  const late = rows.filter((r) => r.overdueKop > 0).sort((a, b) => b.overdueDays - a.overdueDays);
  const due = rows.filter((r) => r.overdueKop === 0);
  const ordered = [...late, ...due];
  const first = ordered[0] as TodayRow;
  const last = lastPaidOf(ordered);
  return {
    personId: first.client.personId,
    client: first.client,
    rows: ordered,
    overdueKop: sum(late.map((r) => r.overdueKop)),
    overdueDays: Math.max(0, ...late.map((r) => r.overdueDays)),
    todayKop: sum(due.map((r) => r.dueKop)),
    paidKop,
    goods: [...new Set(ordered.flatMap((r) => (r.goods ? [r.goods.name] : [])))],
    section: ordered.find((r) => r.goods)?.goods?.section ?? null,
    lastPaidOn: last.on,
    lastPaidKop: last.kop,
    promise: null,
  };
}

export function todayPeople(data: Today): TodayPeople {
  // Люди в порядке первого появления: просрочка (порядок API), потом ждём сегодня.
  const byPerson = new Map<string, TodayRow[]>();
  for (const r of [...data.overdue, ...data.dueToday]) {
    const list = byPerson.get(r.client.personId);
    if (list) list.push(r);
    else byPerson.set(r.client.personId, [r]);
  }
  const paidBy = new Map(data.paidToday.map((p) => [p.personId, p.amountKop]));
  const people = [...byPerson.values()].map((rows) =>
    personOf(rows, paidBy.get((rows[0] as TodayRow).client.personId) ?? 0),
  );
  const late = people
    .filter((p) => p.overdueKop > 0)
    .sort((a, b) => a.overdueDays - b.overdueDays || a.overdueKop - b.overdueKop);
  const wait = people.filter((p) => p.overdueKop === 0);
  const paid = data.paidToday.filter((p) => !byPerson.has(p.personId));
  return {
    late,
    wait,
    paid,
    lateKop: sum(late.map((p) => p.overdueKop)),
    waitKop: sum(wait.map((p) => p.todayKop)),
    paidKop: sum(paid.map((p) => p.amountKop)),
  };
}
