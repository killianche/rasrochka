// Статус договора и строка рассрочки — что показать (13.11.2026, правки в
// одном месте). Строка магазина (кабинет: «Рассрочки» и карточка клиента,
// apps/web/src/features/contracts/contract-row.tsx) и карточка покупателя
// («Мои рассрочки», «Закрытые»: apps/client/src/ui/installment.tsx →
// InstallmentCard) показывают разное, но каждая решает здесь: какие поля, какие
// подписи, какой тон. Добавить или убрать сведение в строке — правка здесь.

import { formatRub } from "@rasrochka/core";
import {
  BUYER_DUE,
  CLIENT,
  COLLECTIONS,
  type CONTRACT_STATUSES,
  type DueState,
  daysBetween,
  dueState,
  type StatusTone,
  statusLook,
} from "@rasrochka/rules";
import { formatDayMonth, formatDayMonthShort, t } from "@rasrochka/texts";
import type { Audience } from "./audience";

type ContractStatus = (typeof CONTRACT_STATUSES)[number];
const CLOSED: readonly string[] = CLIENT.closedStatuses;
const L = t.contracts.list;

export interface ContractStatusView {
  /** «Погашен»; покупателю, который уже подтвердил, — «ждём магазин». */
  label: string;
  tone: StatusTone;
  /** Тон короткого факта строки: good, danger или тихий. */
  fact: "good" | "danger" | "mute";
  /** Значок — имя из реестра иконок (packages/rules/src/icons.ts). */
  icon: string;
}

export function contractStatusView(
  status: string,
  { audience = "store", awaitsMe = true }: { audience?: Audience; awaitsMe?: boolean } = {},
): ContractStatusView {
  const s = status as ContractStatus;
  const look = statusLook("contract", s);
  return {
    label:
      audience === "buyer" && s === "awaiting_signature" && !awaitsMe
        ? t.buyer.contract.awaitingStore
        : t.contracts.status[s],
    tone: look.tone,
    fact: look.tone === "good" ? "good" : look.tone === "danger" ? "danger" : "mute",
    icon: look.icon,
  };
}

export interface StoreContractRowInput {
  number: string;
  status: string;
  totalKop: number;
  downKop: number;
  waivedKop: number;
  remainingKop: number;
  overdueKop: number;
  overdueDays: number;
  client: { lastName: string; firstName: string };
  goods: { name: string; count: number } | null;
  /** Перенесена из тетради (E2.5, D-121). */
  imported?: boolean;
  /** Самый ранний незакрытый срок; погашен — null. */
  nextDueDate?: string | null;
  /** Неоплачено по срокам сегодня и раньше; из них — со сроком сегодня. */
  dueNowKop?: number;
  todayKop?: number;
  /** Первый незакрытый платёж со сроком после сегодня. */
  after?: { date: string; kop: number } | null;
  /** Платежи графика: всего, не закрыто, из них просрочено. */
  paymentsTotal?: number;
  paymentsLeft?: number;
  paymentsLate?: number;
}

/**
 * Что с ближайшим платежом (владелец 16.11.2026, разбор финансиста): просрочка с днями,
 * льготные дни, сегодня, скоро, обычный срок или первый платёж. Сумма — сколько ждём.
 */
export interface PayState {
  kind: "late" | "grace" | "today" | "soon" | "next" | "first";
  label: string;
  amount: string;
  /** late — красный, grace и today — латунь, soon — обычный, next и first — тихий. */
  tone: "danger" | "warning" | "ink" | "mute";
  /** Просрочка дольше верхней границы отчёта (больше месяца) — плашкой. */
  severe: boolean;
}

/** Отрезки по платежам: оплачено, просрочено (после оплаченных), текущий — латунью. */
export interface PaySegments {
  total: number;
  paid: number;
  late: number;
  /** Следующий после просроченных — срок сегодня или в льготные дни. */
  current: boolean;
  caption: string;
  /** «просрочено 2» — красным рядом с подписью; нет просроченных — null. */
  lateNote: string | null;
  spoken: string;
}

export interface StoreContractRow {
  active: boolean;
  overdue: boolean;
  /** Плитка товара красная: действующий с просрочкой. */
  thumbDanger: boolean;
  /** Имя без отчества (редизайн §5.1); в карточке клиента — товар или номер. */
  title: string;
  /** Строка под заголовком: товар и сколько их; в карточке клиента — номер. */
  goods: { name: string; count: number } | null;
  /** Справа: остаток у действующего, итог у остальных. */
  amount: string;
  amountLabel: string;
  amountMute: boolean;
  /** Метка «Из тетради» и подсказка: клиент не подтверждал (D-121); нет — null. */
  tag: { label: string; hint: string } | null;
  /** Статус не действующего («Погашен», «Ждёт подписи»); у действующего — null. */
  fact: { kind: "status"; label: string; tone: ContractStatusView["fact"]; icon: string } | null;
  /** Ближайший платёж у действующего; нечего ждать — null. */
  state: PayState | null;
  /** Отрезки у действующего и погашенного; нет графика — null. */
  segments: PaySegments | null;
}

const B = t.contracts.brief;

function payState(c: StoreContractRowInput, today: string): PayState | null {
  const rub = (kop: number) => formatRub(BigInt(kop));
  const quiet = (kind: PayState["kind"], label: string, kop: number, tone: PayState["tone"]) => ({
    kind,
    label,
    amount: rub(kop),
    tone,
    severe: false,
  });
  if (c.overdueKop > 0) {
    return {
      kind: "late",
      label: B.late(c.overdueDays),
      amount: rub(c.overdueKop),
      tone: "danger",
      severe: c.overdueDays > (COLLECTIONS.reportOverdueBuckets.at(-1) ?? 30),
    };
  }
  const dueNow = c.dueNowKop ?? 0;
  const todayKop = c.todayKop ?? 0;
  // Срок прошёл, но льготные дни ещё идут: просрочки в базе пока нет.
  if (dueNow - todayKop > 0 && c.nextDueDate && c.nextDueDate < today) {
    return quiet("grace", B.grace(formatDayMonthShort(c.nextDueDate)), dueNow, "warning");
  }
  if (todayKop > 0) return quiet("today", B.today, todayKop, "warning");
  const after = c.after;
  if (!after) return null;
  const ahead = daysBetween(today, after.date);
  if (ahead <= BUYER_DUE.soonDays) {
    return quiet("soon", ahead <= 1 ? B.tomorrow : B.inDays(ahead), after.kop, "ink");
  }
  const day = formatDayMonthShort(after.date);
  const first = !c.imported && (c.paymentsLeft ?? 0) === (c.paymentsTotal ?? 0);
  return quiet(first ? "first" : "next", first ? B.first(day) : B.next(day), after.kop, "mute");
}

function paySegments(c: StoreContractRowInput, active: boolean): PaySegments | null {
  const total = c.paymentsTotal ?? 0;
  if (total === 0 || (!active && c.status !== "completed")) return null;
  const left = Math.min(total, Math.max(0, c.paymentsLeft ?? 0));
  const paid = total - left;
  const late = active ? Math.min(left, Math.max(0, c.paymentsLate ?? 0)) : 0;
  const current = active && late < left && ((c.dueNowKop ?? 0) > 0 || (c.todayKop ?? 0) > 0);
  return {
    total,
    paid,
    late,
    current,
    caption: c.imported && active ? B.leftOf(left) : B.paidOf(paid, total),
    lateNote: late > 0 ? B.lateOf(late) : null,
    spoken: B.spoken(paid, total, late),
  };
}

export function storeContractRow(
  c: StoreContractRowInput,
  { withClient, today }: { withClient: boolean; today: string },
): StoreContractRow {
  const total = BigInt(c.totalKop);
  const active = c.status === "active";
  const overdue = c.overdueKop > 0;
  const status = contractStatusView(c.status);
  return {
    active,
    overdue,
    thumbDanger: active && overdue,
    title: withClient ? `${c.client.lastName} ${c.client.firstName}` : (c.goods?.name ?? c.number),
    goods: withClient ? c.goods : c.goods ? { name: c.number, count: c.goods.count } : null,
    amount: formatRub(active ? BigInt(c.remainingKop) : total),
    amountLabel: active ? L.leftLabel : L.totalLabel,
    amountMute: !active,
    tag: c.imported ? { label: t.clientImport.badge, hint: t.clientImport.badgeHint } : null,
    fact: active
      ? null
      : { kind: "status", label: status.label, tone: status.fact, icon: status.icon },
    state: active ? payState(c, today) : null,
    segments: paySegments(c, active),
  };
}

export interface BuyerContractRowInput {
  status: string;
  awaitsMe: boolean;
  title: string | null;
  number: string;
  store: { name: string };
  paidKop: number;
  waivedKop: number;
  downPaidKop: number;
  installmentsTotalKop: number;
  installmentsPaid: number;
  installmentsCount: number;
  remainingKop: number;
  overdueKop: number;
  overdueDays: number;
  nextDueDate: string | null;
  nextDueKop: number | null;
}

export interface BuyerContractRow {
  title: string;
  store: string;
  /** Не «действует» — пилюлей; у действующего — null. */
  status: ContractStatusView | null;
  /** Полоса: взнос своей частью (D-103) и закрытая часть графика; нет — null. */
  progress: {
    paidKop: bigint;
    downKop: bigint;
    totalKop: bigint;
    paidCount: number;
    totalCount: number;
    remainingKop: bigint;
  } | null;
  overdue: { amountKop: bigint; due: DueState } | null;
  next: { amountKop: bigint; date: string; due: DueState } | null;
}

export function buyerContractRow(c: BuyerContractRowInput, today: string): BuyerContractRow {
  const active = c.status === "active";
  // У отменённого и ждущего подтверждения платить по графику ещё (или уже) нечего — без полосы.
  const withProgress = active || (CLOSED.includes(c.status) && c.status !== "cancelled");
  return {
    title: c.title ?? c.number,
    store: c.store.name,
    status: active
      ? null
      : contractStatusView(c.status, { audience: "buyer", awaitsMe: c.awaitsMe }),
    progress: withProgress
      ? {
          // Полоса — принятый взнос (своей частью, D-103) и закрытая часть графика
          // (оплачено и списано магазином), как в герое договора.
          paidKop: BigInt(c.paidKop) + BigInt(c.waivedKop),
          downKop: BigInt(c.downPaidKop),
          totalKop: BigInt(c.downPaidKop) + BigInt(c.installmentsTotalKop),
          paidCount: c.installmentsPaid,
          totalCount: c.installmentsCount,
          remainingKop: BigInt(c.remainingKop),
        }
      : null,
    overdue:
      active && c.overdueKop > 0
        ? {
            amountKop: BigInt(c.overdueKop),
            due: { kind: "overdue", days: c.overdueDays },
          }
        : null,
    next:
      active && c.nextDueDate && c.nextDueKop !== null
        ? {
            amountKop: BigInt(c.nextDueKop),
            date: formatDayMonth(c.nextDueDate),
            due: dueState(c.nextDueDate, today),
          }
        : null,
  };
}
