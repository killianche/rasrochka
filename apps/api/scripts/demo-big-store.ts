// «Большой магазин» в демо (цикл 7, угол 2): обычный рабочий день пилота через
// три месяца — 150 договоров, 20 просрочек разной давности (1–7, 8–30, 31–90,
// больше 90 дней), три человека принимают деньги, два «я оплатил» ждут
// проверки. Здесь — только план: кто, что, когда и сколько; суммы и график —
// ядром (quoteTariff, schedule), как у настоящих договоров. Запись в базу —
// demo-seed.ts (seedBigStore). Всё выдумано, случайность — с постоянным зерном:
// каждую ночь те же договоры.
import {
  type InstallmentRow,
  quoteTariff,
  schedule,
  type TariffKop,
  tariffFromKop,
} from "@rasrochka/core";
import { addDays, CLIENTS, defaultFirstDue } from "@rasrochka/rules";

export const BIG_CONTRACTS = 150;

/** Сколько просрочек какой давности (дни от первого неоплаченного платежа). */
export const BIG_OVERDUE_AGES = [
  2, 4, 5, 6, 7, 9, 12, 16, 21, 27, 33, 41, 48, 57, 66, 74, 85, 97, 118, 146,
];

const LAST = [
  "Албогачиев",
  "Аушев",
  "Бекбузаров",
  "Богатырев",
  "Гагиев",
  "Газдиев",
  "Гандалоев",
  "Гореев",
  "Дзейтов",
  "Долаков",
  "Евкуров",
  "Зязиков",
  "Измайлов",
  "Картоев",
  "Костоев",
  "Кодзоев",
  "Курскиев",
  "Мамилов",
  "Марзиев",
  "Матиев",
  "Мержоев",
  "Мусиев",
  "Нальгиев",
  "Оздоев",
  "Озиев",
  "Падиев",
  "Плиев",
  "Саутиев",
  "Тумгоев",
  "Угурчиев",
  "Хамхоев",
  "Хашагульгов",
  "Цицкиев",
  "Чахкиев",
  "Шадиев",
  "Эгиев",
  "Яндиев",
  "Аматов",
  "Барахоев",
  "Ведзижев",
];
const FIRST_M = [
  "Адам",
  "Ахмед",
  "Башир",
  "Магомед",
  "Мурад",
  "Ислам",
  "Тимур",
  "Руслан",
  "Хасан",
  "Ильяс",
];
const FIRST_F = [
  "Амина",
  "Зарема",
  "Лейла",
  "Мадина",
  "Петимат",
  "Хава",
  "Седа",
  "Марьям",
  "Фатима",
  "Аза",
];

/** Зерно — постоянное: ночной сброс даёт те же данные (ссылки и разбор сверяются). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BigClient {
  lastName: string;
  firstName: string;
  phone: string;
  /**
   * Выдуманный паспорт (серия 0000, номер 3XXXXX — не пересекается с 1XXXXX
   * остальных демо-клиентов): без паспорта договор не оформить (D-075) и
   * покупатель не войдёт в приложение (D-079) — а должник «Большого магазина»
   * подаёт заявление «трудно платить» (E1.10).
   */
  passport: { series: string; number: string };
}

/**
 * Клиенты заводятся через API, как в кабинете, — значит, в пределах дневного
 * лимита магазина (CLIENTS.createPerOrgDay): 150 договоров на 100 человек,
 * у части — по два, как у постоянных покупателей.
 */
export function bigClients(n = CLIENTS.createPerOrgDay.active): BigClient[] {
  const r = rng(7);
  return Array.from({ length: n }, (_, i) => {
    const female = i % 3 === 0;
    const base = LAST[i % LAST.length] as string;
    return {
      lastName: female ? `${base.replace(/ев$/, "ева").replace(/ов$/, "ова")}` : base,
      firstName: (female ? FIRST_F : FIRST_M)[Math.floor(r() * 10)] as string,
      // +7 938 3XX-XX-XX: выдуманные, никуда не звонят.
      phone: `+79383${String(i).padStart(6, "0")}`,
      passport: { series: "0000", number: `3${String(i).padStart(5, "0")}` },
    };
  });
}

export type BigKind = "ontime" | "overdue" | "completed" | "fresh";

export interface BigPayment {
  seq: number;
  amount: bigint;
  paidOn: string;
  /** Кто принял: 0 — владелец, 1 — продавец, 2 — кассир. */
  staff: number;
}

export interface BigContract {
  kind: BigKind;
  client: number;
  product: number;
  term: number;
  signedOn: string;
  firstDue: string;
  price: bigint;
  down: bigint;
  markup: bigint;
  total: bigint;
  remaining: bigint;
  rows: InstallmentRow[];
  payments: BigPayment[];
  /** Покупатель сообщил «я оплатил» — ждёт проверки. */
  claim: bigint | null;
  createdBy: number;
}

/** Тот же день через k месяцев (день 1–28). */
function monthsBack(day: string, k: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const index = m - 1 - k;
  const year = y + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;
}

/** Ближайший день ≤ 28 не позже `day`: у договора число платежа 1–28 (04 §5). */
function upTo28(day: string): string {
  let x = day;
  while (Number(x.slice(8)) > 28) x = addDays(x, -1);
  return x;
}

/**
 * План договоров. Суммы — ядро по условиям магазина; оплаты — по графику:
 * вовремя (в день платежа или на день-два раньше), у просроченных — до первого
 * неоплаченного платежа нужной давности.
 */
export function bigPlan(
  today: string,
  tariff: TariffKop,
  prices: readonly bigint[],
  clients: number,
): BigContract[] {
  const r = rng(42);
  const t = tariffFromKop(tariff);
  const terms = [3, 6, 10, 12].filter((n) => t.terms.includes(n));
  const kinds: BigKind[] = [
    ...Array<BigKind>(BIG_OVERDUE_AGES.length).fill("overdue"),
    ...Array<BigKind>(14).fill("completed"),
    ...Array<BigKind>(8).fill("fresh"),
  ];
  while (kinds.length < BIG_CONTRACTS) kinds.push("ontime");
  const out: BigContract[] = [];
  kinds.forEach((kind, i) => {
    const product = Math.floor(r() * prices.length);
    const price = prices[product] as bigint;
    let term = terms[Math.floor(r() * terms.length)] as number;
    let firstDue: string;
    let paidRows = 0;
    if (kind === "overdue") {
      term = Math.max(term, 6);
      const age = BIG_OVERDUE_AGES[i] as number;
      paidRows = Math.floor(r() * 3);
      firstDue = monthsBack(upTo28(addDays(today, -age)), paidRows);
    } else if (kind === "completed") {
      term = 3;
      firstDue = monthsBack(upTo28(addDays(today, -Math.floor(20 + r() * 40))), 3);
    } else if (kind === "fresh") {
      firstDue = defaultFirstDue(addDays(today, -Math.floor(r() * 6)));
    } else {
      // Подписан от двух недель до четырёх месяцев назад.
      firstDue = defaultFirstDue(addDays(today, -Math.floor(14 + r() * 110)));
    }
    const signedOn = addDays(monthsBack(firstDue, 1), 0);
    const q = quoteTariff(t, { price, termMonths: term });
    const rows = schedule(q, firstDue);
    const payments: BigPayment[] = [];
    rows.forEach((row, k) => {
      const due = row.due;
      const paid =
        kind === "completed" ||
        (kind === "overdue"
          ? k < paidRows
          : due < today || (due <= addDays(today, 3) && r() < 0.35));
      if (!paid) return;
      // Оплаты на этой неделе — сегодня: «кто сколько принял сегодня».
      const paidOn =
        due > today ? today : due < addDays(today, -2) ? addDays(due, -Math.floor(r() * 2)) : today;
      payments.push({ seq: row.seq, amount: row.amount, paidOn, staff: Math.floor(r() * 3) });
    });
    if (kind === "overdue" && i % 4 === 1) {
      // Частично оплаченный просроченный платёж — как в жизни.
      const row = rows[paidRows] as InstallmentRow;
      payments.push({
        seq: row.seq,
        amount: row.amount / 2n - ((row.amount / 2n) % 10_000n),
        paidOn: addDays(row.due, 1),
        staff: 2,
      });
    }
    out.push({
      kind,
      client: i % clients,
      product,
      term,
      signedOn,
      firstDue,
      price,
      down: q.down,
      markup: q.markup,
      total: q.total,
      remaining: q.remaining,
      rows,
      payments,
      claim: null,
      createdBy: i % 2,
    });
  });
  // Два «я оплатил» ждут проверки — у действующих, на ближайший платёж.
  const waiting = out.filter((c) => c.kind === "ontime").slice(0, 2);
  for (const c of waiting) {
    const open = c.rows.find((row) => !c.payments.some((p) => p.seq === row.seq));
    if (open) c.claim = open.amount;
  }
  return out;
}
