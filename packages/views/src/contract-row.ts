// Статус договора и строка рассрочки — что показать (13.11.2026, правки в
// одном месте). Строка магазина (кабинет: «Рассрочки» и карточка клиента,
// apps/web/src/features/contracts/contract-row.tsx) и карточка покупателя
// («Мои рассрочки», «Закрытые»: apps/client/src/ui/installment.tsx →
// InstallmentCard) показывают разное, но каждая решает здесь: какие поля, какие
// подписи, какой тон. Добавить или убрать сведение в строке — правка здесь.

import { formatRub } from "@rasrochka/core";
import {
  CLIENT,
  type CONTRACT_STATUSES,
  type DueState,
  dueState,
  type StatusTone,
  statusLook,
} from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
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
  /** Доля оплаты графика (без взноса и списанного), целые проценты. */
  pct: number;
  /** Доля оплаты для диктора. */
  paidSpoken: string;
  /** Справа: остаток у действующего, итог у остальных. */
  amount: string;
  amountLabel: string;
  amountMute: boolean;
  /** Метка «Из тетради» и подсказка: клиент не подтверждал (D-121); нет — null. */
  tag: { label: string; hint: string } | null;
  /** Факт справа: просрочка или статус не действующего; нет — null. */
  fact:
    | { kind: "overdue"; label: string; spoken: string }
    | { kind: "status"; label: string; tone: ContractStatusView["fact"]; icon: string }
    | null;
}

export function storeContractRow(
  c: StoreContractRowInput,
  { withClient }: { withClient: boolean },
): StoreContractRow {
  const total = BigInt(c.totalKop);
  const active = c.status === "active";
  const overdue = c.overdueKop > 0;
  // Как полоса в карточке договора (paymentProgress): доля графика без первого
  // взноса и без списанного магазином — иначе в списке «Оплачено 9 %», а в
  // карточке «0 ₽ из 13 094 ₽», и прощённый долг выглядит оплаченным.
  const plan = total - BigInt(c.downKop) - BigInt(c.waivedKop);
  const paid = plan - BigInt(c.remainingKop);
  // Доля — только для рисунка и подписи; деньги — копейками, без float.
  const pct = plan > 0n ? Number((paid * 100n) / plan) : 100;
  const overdueRub = formatRub(BigInt(c.overdueKop));
  const status = contractStatusView(c.status);
  return {
    active,
    overdue,
    thumbDanger: active && overdue,
    title: withClient ? `${c.client.lastName} ${c.client.firstName}` : (c.goods?.name ?? c.number),
    goods: withClient ? c.goods : c.goods ? { name: c.number, count: c.goods.count } : null,
    pct,
    paidSpoken: L.paidSpoken(pct, formatRub(paid), formatRub(plan)),
    amount: formatRub(active ? BigInt(c.remainingKop) : total),
    amountLabel: active ? L.leftLabel : L.totalLabel,
    amountMute: !active,
    tag: c.imported ? { label: t.clientImport.badge, hint: t.clientImport.badgeHint } : null,
    fact: overdue
      ? {
          kind: "overdue",
          label: L.overdueFact(overdueRub),
          spoken: L.overdueLine(c.overdueDays, overdueRub),
        }
      : active
        ? null
        : { kind: "status", label: status.label, tone: status.fact, icon: status.icon },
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
