// «Покупатели» стопками (этап 5 «Сейфа», D-144, макет ux2/smes/2-people): API
// отдаёт договоры (в графике, ждут подписи, закрытые), экран показывает людей —
// каждый ровно в одной стопке:
//   • «Просрочено» — есть хоть один договор с просрочкой (то же, что на «Сегодня»);
//   • «Ждут подписи» — просрочки нет, есть договор, который ждёт подписи;
//   • «В графике» — остальные с договором в графике.
// Ниже стопок — два списка из тех же людей, не отдельные группы:
//   • «Скоро закроют» — из «В графике», осталось не больше LISTS.soonCloseLeft платежей;
//   • «Закрыли все договоры» — только закрытые договоры, в стопках их нет.
// Чип «Сегодня» — люди «В графике», чей следующий платёж сегодня или уже наступил
// (льготные дни): просроченных среди них нет, они в своей стопке.
import { LISTS } from "@rasrochka/rules";
import type { ContractListItem } from "@/api/adapter";
import { lastPaidOf } from "@/lib/last-paid";

type Client = ContractListItem["client"];

export interface BoardPerson {
  personId: string;
  client: Client;
  /** Договоры в графике и ждущие подписи: сначала с просрочкой (дольше — выше). */
  rows: ContractListItem[];
  /** Σ просрочки; дни — максимум по договорам. */
  overdueKop: number;
  overdueDays: number;
  /** Товары договоров (самый дорогой каждого), без повторов. */
  goods: string[];
  /** Раздел первого товара и номер первого договора — цвет карточки «В графике». */
  section: string | null;
  number: string;
  /** День последней оплаты — самый поздний по договорам; не платил — null. */
  lastPaidOn: string | null;
  /** Сколько принесли в тот день по всем договорам (lastPaidOf); не платил — null. */
  lastPaidKop: number | null;
  /** Договоры в графике: Σ остатка и Σ рассрочки (цена − взнос). */
  remainingKop: number;
  scheduleKop: number;
  /** Платежи графика по всем договорам в графике. */
  paymentsTotal: number;
  paymentsLeft: number;
  onTime: { kept: number; due: number };
  /** Ближайший платёж: самый ранний срок, Σ сумм с этим сроком. */
  next: { date: string; kop: number } | null;
  /** Ждут подписи: Σ взносов и день самого раннего такого договора. */
  downKop: number;
  waitingSince: string | null;
}

export interface ClosedPerson {
  personId: string;
  client: Client;
}

export interface PeopleBoard {
  late: BoardPerson[];
  pending: BoardPerson[];
  schedule: BoardPerson[];
  /** Из «В графике»: платят сегодня. */
  today: BoardPerson[];
  /** Из «В графике»: скоро закроют. */
  soon: BoardPerson[];
  closed: ClosedPerson[];
  /** «Должны магазину» — Σ остатка договоров в графике. */
  owedKop: number;
  /** Люди в стопках. */
  people: number;
}

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

function personOf(rows: ContractListItem[]): BoardPerson {
  const active = rows.filter((r) => r.status === "active");
  const pending = rows.filter((r) => r.status === "awaiting_signature");
  const late = active.filter((r) => r.overdueKop > 0).sort((a, b) => b.overdueDays - a.overdueDays);
  const ordered = [...late, ...active.filter((r) => r.overdueKop === 0), ...pending];
  const first = ordered[0] as ContractListItem;
  const dates = active.map((r) => r.nextDueDate).filter((d): d is string => d !== null);
  const nextDate = dates.sort()[0] ?? null;
  const last = lastPaidOf(ordered);
  return {
    personId: first.client.id,
    client: first.client,
    rows: ordered,
    overdueKop: sum(late.map((r) => r.overdueKop)),
    overdueDays: Math.max(0, ...late.map((r) => r.overdueDays)),
    goods: [...new Set(ordered.flatMap((r) => (r.goods ? [r.goods.name] : [])))],
    section: ordered.find((r) => r.goods)?.goods?.section ?? null,
    number: first.number,
    lastPaidOn: last.on,
    lastPaidKop: last.kop,
    remainingKop: sum(active.map((r) => r.remainingKop)),
    scheduleKop: sum(active.map((r) => r.totalKop - r.downKop)),
    paymentsTotal: sum(active.map((r) => r.paymentsTotal)),
    paymentsLeft: sum(active.map((r) => r.paymentsLeft)),
    onTime: {
      kept: sum(active.map((r) => r.onTime.kept)),
      due: sum(active.map((r) => r.onTime.due)),
    },
    next:
      nextDate === null
        ? null
        : {
            date: nextDate,
            kop: sum(
              active.filter((r) => r.nextDueDate === nextDate).map((r) => r.nextDueKop ?? 0),
            ),
          },
    downKop: sum(pending.map((r) => r.downKop)),
    waitingSince: pending.map((r) => r.createdAt.slice(0, 10)).sort()[0] ?? null,
  };
}

const byName = (a: { client: Client }, b: { client: Client }) =>
  a.client.lastName.localeCompare(b.client.lastName, "ru") ||
  a.client.firstName.localeCompare(b.client.firstName, "ru");

export function peopleBoard(items: readonly ContractListItem[], today: string): PeopleBoard {
  const open = new Map<string, ContractListItem[]>();
  const closed = new Map<string, Client>();
  for (const r of items) {
    if (r.status === "active" || r.status === "awaiting_signature") {
      const list = open.get(r.client.id);
      if (list) list.push(r);
      else open.set(r.client.id, [r]);
    } else if (r.status === "completed") {
      closed.set(r.client.id, r.client);
    }
  }
  const people = [...open.values()].map(personOf);
  // Как «Сегодня»: свежая просрочка сверху, самая давняя внизу — она раскрыта.
  const late = people
    .filter((p) => p.overdueKop > 0)
    .sort((a, b) => a.overdueDays - b.overdueDays || a.overdueKop - b.overdueKop);
  // Ждут подписи: дольше ждём — ниже, раскрыта.
  const pending = people
    .filter((p) => p.overdueKop === 0 && p.waitingSince !== null)
    .sort((a, b) => (b.waitingSince ?? "").localeCompare(a.waitingSince ?? "") || byName(a, b));
  const inStacks = new Set([...late, ...pending].map((p) => p.personId));
  // В графике: ближайший срок сверху.
  const schedule = people
    .filter((p) => !inStacks.has(p.personId))
    .sort((a, b) => (a.next?.date ?? "9999").localeCompare(b.next?.date ?? "9999") || byName(a, b));
  return {
    late,
    pending,
    schedule,
    today: schedule.filter((p) => p.next !== null && p.next.date <= today),
    soon: schedule
      .filter((p) => p.paymentsLeft > 0 && p.paymentsLeft <= LISTS.soonCloseLeft)
      .sort((a, b) => a.paymentsLeft - b.paymentsLeft || byName(a, b)),
    closed: [...closed.entries()]
      .filter(([id]) => !open.has(id))
      .map(([personId, client]) => ({ personId, client }))
      .sort(byName),
    owedKop: sum(people.map((p) => p.remainingKop)),
    people: people.length,
  };
}
