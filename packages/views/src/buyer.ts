// Карточка покупателя в кабинете (этап 6 «Сейфа», D-144/D-146, FINANCE.md §3,
// макет ux2/smes/3-person): что показать первым — ответ «давать ли ещё товар» с
// причиной, плитки для решения, «получить сейчас» с составом суммы и подсказку
// «сколько можно дать». Только цифры по договорам ЭТОГО магазина (D-088).
// Веб рисует; эта функция решает, какие цифры и какими словами.
import { formatRub } from "@rasrochka/core";
import { BUYER_LIMIT, type ClientLetter } from "@rasrochka/rules";
import { formatDayMonthShort, t } from "@rasrochka/texts";

const B = t.clients.buyer;
const rub = (kop: number) => formatRub(BigInt(kop));

export interface BuyerContractInput {
  id: string;
  status: string;
  /** Короткое или полное название товара; нет — null. */
  goodsName: string | null;
  totalKop: number;
  remainingKop: number;
  overdueKop: number;
  overdueDays: number;
  monthlyKop: number;
  dueNowKop: number;
  todayKop: number;
  after: { date: string; kop: number } | null;
  lastPaidOn: string | null;
  lastPaidKop: number | null;
  onTime: { kept: number; due: number };
}

export interface BuyerInput {
  today: string;
  letter: ClientLetter;
  /** Точки истории карточки (наступившие платежи этого магазина). */
  history: readonly { dueDate: string; lateDays: number; settled: boolean }[];
  contracts: readonly BuyerContractInput[];
}

export type BuyerVerdictKind = "late" | "careful" | "withDown" | "yes" | "fresh";
export type BuyerTone = "danger" | "warn" | "good" | "neutral";

export interface BuyerPayer {
  id: string;
  goodsName: string | null;
  dueNowKop: number;
  remainingKop: number;
}

export interface BuyerView {
  verdict: { kind: BuyerVerdictKind; tone: BuyerTone; title: string; reason: string };
  tiles: {
    lastPaid: { on: string; kop: number; daysAgo: number } | null;
    onTime: { kept: number; due: number };
    monthlyKop: number;
    monthlyCount: number;
    /** «Всего должен» — только при двух и больше открытых договорах. */
    owes: { kop: number; count: number } | null;
    /** Σ «осталось заплатить» по открытым договорам (для «после покупки» в заявке). */
    remainingKop: number;
  };
  now: {
    kop: number;
    overdueKop: number;
    overdueDays: number;
    /** Срок самого раннего просроченного платежа. */
    oldestDue: string | null;
    todayKop: number;
    /** Срок прошёл, но ещё в льготных днях — не просрочка. */
    graceKop: number;
    /** Договоры, по которым есть что получить сейчас (кнопка «Принять» у каждого). */
    payers: BuyerPayer[];
    /** Варианты суммы, когда договор с долгом один: «часть» и «с декабрём». */
    part: number | null;
    withNext: { kop: number; month: number } | null;
    /** Ничего не должен сейчас — ближайший платёж (Σ по договорам этого дня). */
    next: { date: string; kop: number } | null;
  };
  limit:
    | { kind: "late"; kop: number }
    | { kind: "none" }
    | {
        kind: "hint";
        without: { kop: number; like: string | null } | null;
        withoutWhy: string;
        withDown: { kop: number; like: string | null } | null;
      };
  counts: { open: number; closed: number; pending: number };
}

const daysBetween = (from: string, to: string) =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
const addDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

/** Самый дорогой договор из списка: сумма и товар. */
function biggest(list: readonly BuyerContractInput[]) {
  let top: BuyerContractInput | null = null;
  for (const c of list) if (top === null || c.totalKop > top.totalKop) top = c;
  return top;
}

export function buyerView(input: BuyerInput): BuyerView {
  const { today, contracts } = input;
  const open = contracts.filter((c) => c.status === "active");
  const closed = contracts.filter((c) => c.status === "completed");
  // Возвращённые и прощённые тоже история: их платежи входят во «вовремя» и в
  // последнюю оплату (FINANCE.md §1.2 «по всем договорам»), но не в «чистые закрытые».
  const ended = contracts.filter((c) => c.status === "returned" || c.status === "written_off");
  const counted = [...open, ...closed, ...ended];

  // Последняя оплата — по всем договорам: дата и сколько принесли в тот день.
  let lastOn: string | null = null;
  for (const c of counted)
    if (c.lastPaidOn && (lastOn === null || c.lastPaidOn > lastOn)) lastOn = c.lastPaidOn;
  const lastKop =
    lastOn === null
      ? 0
      : sum(counted.filter((c) => c.lastPaidOn === lastOn).map((c) => c.lastPaidKop ?? 0));
  const lastPaid =
    lastOn === null ? null : { on: lastOn, kop: lastKop, daysAgo: daysBetween(lastOn, today) };

  const onTime = {
    kept: sum(counted.map((c) => c.onTime.kept)),
    due: sum(counted.map((c) => c.onTime.due)),
  };
  const overdueKop = sum(open.map((c) => c.overdueKop));
  const overdueDays = Math.max(0, ...open.map((c) => (c.overdueKop > 0 ? c.overdueDays : 0)));
  const cleanClosed = closed.filter((c) => c.onTime.due > 0 && c.onTime.kept === c.onTime.due);

  // Опоздания: худшее за всё время и есть ли среди последних наступивших.
  const matured = [...input.history].sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const worst = Math.max(0, ...matured.filter((h) => h.settled).map((h) => h.lateDays));
  const recentLate = matured.slice(0, BUYER_LIMIT.recentPayments).some((h) => h.lateDays > 0);

  const lastText = lastPaid ? `${formatDayMonthShort(lastPaid.on)} — ${rub(lastPaid.kop)}` : null;
  const parts = {
    closed: cleanClosed.length > 0 ? B.why.closed(cleanClosed.length) : null,
    onTime: onTime.due > 0 ? B.why.onTime(onTime.kept, onTime.due) : null,
    worst: worst > 0 ? B.why.worst(worst) : null,
  };
  const verdict = ((): BuyerView["verdict"] => {
    const join = (...xs: (string | null)[]) => xs.filter(Boolean).join(" ");
    if (overdueKop > 0)
      return {
        kind: "late",
        tone: "danger",
        title: B.verdict.late(rub(overdueKop)),
        reason: join(B.why.late(overdueDays, lastText), parts.closed, parts.onTime),
      };
    if (input.letter === "V")
      return {
        kind: "careful",
        tone: "danger",
        title: B.verdict.careful,
        reason: join(parts.onTime, parts.worst),
      };
    if (onTime.due === 0 && input.history.length === 0)
      return { kind: "fresh", tone: "neutral", title: B.verdict.fresh, reason: B.why.fresh };
    if (input.letter === "B" || recentLate)
      return {
        kind: "withDown",
        tone: "warn",
        title: B.verdict.withDown,
        reason: join(parts.onTime, parts.worst, B.why.clean),
      };
    return {
      kind: "yes",
      tone: "good",
      title: B.verdict.yes,
      reason: join(parts.closed, parts.onTime),
    };
  })();

  // «Получить сейчас»: просрочка + сегодняшний + прошедшие в льготных днях.
  const payers = open
    .filter((c) => c.dueNowKop > 0)
    .map((c) => ({
      id: c.id,
      goodsName: c.goodsName,
      dueNowKop: c.dueNowKop,
      remainingKop: c.remainingKop,
    }));
  const nowKop = sum(payers.map((p) => p.dueNowKop));
  const todayKop = sum(open.map((c) => c.todayKop));
  const single = payers.length === 1 ? open.find((c) => c.id === payers[0]?.id) : undefined;
  // «Часть» — половина, круглыми сотнями рублей вниз; меньше 100 ₽ — не предлагаем.
  const half = Math.floor(nowKop / 2 / 10_000) * 10_000;
  const withNextKop = single?.after ? nowKop + single.after.kop : 0;
  let nextDate: string | null = null;
  for (const c of open)
    if (c.after && (nextDate === null || c.after.date < nextDate)) nextDate = c.after.date;
  const next =
    nextDate === null
      ? null
      : {
          date: nextDate,
          kop: sum(open.filter((c) => c.after?.date === nextDate).map((c) => c.after?.kop ?? 0)),
        };

  const limit = ((): BuyerView["limit"] => {
    if (overdueKop > 0) return { kind: "late", kop: overdueKop };
    if (input.letter === "V") return { kind: "none" };
    const base = cleanClosed.length >= BUYER_LIMIT.cleanClosedMin ? biggest(cleanClosed) : null;
    // Ответ «можно, со взносом» — подсказка без взноса его не противоречит (ревью bbaf856).
    const downOnly = verdict.kind === "withDown";
    if (base)
      return {
        kind: "hint",
        without: downOnly ? null : { kop: base.totalKop, like: base.goodsName },
        withoutWhy: downOnly ? B.limit.lateBefore : "",
        withDown: { kop: base.totalKop * BUYER_LIMIT.withDownTimes, like: null },
      };
    // Чистого закрытого нет: со взносом — до самой крупной покупки, которую уже платит.
    const known = onTime.due > 0 ? biggest(counted) : null;
    return {
      kind: "hint",
      without: null,
      withoutWhy: onTime.due > 0 ? B.limit.noClosed : B.limit.noHistory,
      withDown: known ? { kop: known.totalKop, like: known.goodsName } : null,
    };
  })();

  return {
    verdict,
    tiles: {
      lastPaid,
      onTime,
      monthlyKop: sum(open.map((c) => c.monthlyKop)),
      monthlyCount: open.length,
      owes:
        open.length >= 2 ? { kop: sum(open.map((c) => c.remainingKop)), count: open.length } : null,
      remainingKop: sum(open.map((c) => c.remainingKop)),
    },
    now: {
      kop: nowKop,
      overdueKop,
      overdueDays,
      oldestDue: overdueKop > 0 ? addDays(today, -overdueDays) : null,
      todayKop,
      graceKop: Math.max(0, nowKop - overdueKop - todayKop),
      payers,
      part: single && half >= 10_000 && half < nowKop ? half : null,
      withNext:
        single?.after && withNextKop <= single.remainingKop
          ? { kop: withNextKop, month: Number(single.after.date.slice(5, 7)) }
          : null,
      next,
    },
    limit,
    counts: {
      open: open.length,
      closed: closed.length,
      pending: contracts.filter((c) => c.status === "awaiting_signature").length,
    },
  };
}
