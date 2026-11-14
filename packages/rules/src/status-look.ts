// Как показывается статус (цикл 12, «Главное видно»): одна таблица «статус →
// тон и иконка» на веб и приложения. Пилюля статуса (веб —
// apps/web/src/components/ui/status-pill.tsx, приложения — packages/ui-native
// StatusPill) берёт отсюда тон и иконку, подпись — t.status (packages/texts).
// Своих `if (status === …)` с цветом на экранах больше нет.
//
// Тон — общий набор packages/tokens TONES: тот же цвет у ленты платежей, букв
// клиента А/Б/В и пилюли. «Вовремя / действует» = good (как А), «с опозданием,
// частично» = warning (как Б), «просрочен, заблокирован» = danger (как В),
// «ждёт, сегодня» = pending, остальное = neutral. Цвет никогда не единственный
// носитель смысла: у пилюли всегда иконка и слово.
//
// Иконка — имя Lucide (как в файле lucide: «circle-check»). Какое имя какой
// картинкой рисуется — реестры иконок: apps/web/src/components/ui/icons.ts и
// packages/ui-native/src/components/icons.ts (тип IconName не даст забыть).

import { CONTRACT_STATUSES } from "./contracts";
import { REQUEST_STATUSES, type RequestStatus } from "./requests";
import { ORG_STATUSES } from "./roles";

/** Тона статусов — подмножество TONES из packages/tokens (без «stop»). */
export type StatusTone = "good" | "warning" | "danger" | "neutral" | "pending" | "down";

export interface StatusLook {
  tone: StatusTone;
  icon: string;
}

/** Строка графика — installments.status (0000_init.sql, check). */
export const INSTALLMENT_STATUSES = [
  "upcoming",
  "due",
  "partial",
  "paid",
  "overdue",
  "waived",
  "cancelled",
] as const;
export type InstallmentStatus = (typeof INSTALLMENT_STATUSES)[number];

/** Платёж — payments.status (0000_init.sql, check). */
export const PAYMENT_RECORD_STATUSES = ["pending", "confirmed", "rejected", "reversed"] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

/**
 * Статус платежа так, как его видит человек в графике (не из базы, а из строки
 * графика и даты): «Оплачен», «Сегодня», «Скоро», «Просрочка», «Перенесён».
 */
/** Поручитель договора — contract_guarantors.status (0000, 0064; D-120). */
export const GUARANTOR_STATUSES = ["invited", "confirmed", "declined", "paper"] as const;
export type GuarantorStatus = (typeof GUARANTOR_STATUSES)[number];

export const SCHEDULE_STATUSES = [
  "paid",
  "today",
  "next",
  "future",
  "overdue",
  "partial",
  "pending",
  "moved",
  "closed",
  "refunded",
  "down",
] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const STATUS_LOOK = {
  contract: {
    draft: { tone: "neutral", icon: "file-pen" },
    awaiting_signature: { tone: "pending", icon: "hourglass" },
    active: { tone: "good", icon: "circle-check" },
    completed: { tone: "good", icon: "badge-check" },
    cancelled: { tone: "neutral", icon: "circle-x" },
    returned: { tone: "neutral", icon: "undo-2" },
    written_off: { tone: "neutral", icon: "circle-minus" },
  },
  installment: {
    upcoming: { tone: "neutral", icon: "circle" },
    due: { tone: "pending", icon: "calendar-clock" },
    partial: { tone: "warning", icon: "circle-dashed" },
    paid: { tone: "good", icon: "circle-check" },
    overdue: { tone: "danger", icon: "triangle-alert" },
    waived: { tone: "neutral", icon: "circle-minus" },
    cancelled: { tone: "neutral", icon: "circle-x" },
  },
  payment: {
    pending: { tone: "warning", icon: "hourglass" },
    confirmed: { tone: "good", icon: "circle-check" },
    rejected: { tone: "danger", icon: "circle-x" },
    reversed: { tone: "neutral", icon: "undo-2" },
  },
  org: {
    pending: { tone: "pending", icon: "hourglass" },
    active: { tone: "good", icon: "circle-check" },
    suspended: { tone: "warning", icon: "circle-pause" },
    blocked: { tone: "danger", icon: "ban" },
    rejected: { tone: "neutral", icon: "circle-x" },
  },
  schedule: {
    paid: { tone: "good", icon: "circle-check" },
    today: { tone: "pending", icon: "calendar-clock" },
    next: { tone: "pending", icon: "clock" },
    future: { tone: "neutral", icon: "circle" },
    overdue: { tone: "danger", icon: "triangle-alert" },
    partial: { tone: "warning", icon: "circle-dashed" },
    pending: { tone: "warning", icon: "hourglass" },
    moved: { tone: "neutral", icon: "calendar-sync" },
    closed: { tone: "good", icon: "badge-check" },
    refunded: { tone: "neutral", icon: "undo-2" },
    /** Первый взнос (D-103): свой тон и кошелёк — везде, где он виден. */
    down: { tone: "down", icon: "wallet" },
  },
  // Отказ поручителя — мягко (warning): договор ещё можно спасти, это не просрочка.
  guarantor: {
    invited: { tone: "pending", icon: "hourglass" },
    confirmed: { tone: "good", icon: "circle-check" },
    declined: { tone: "warning", icon: "circle-x" },
    paper: { tone: "neutral", icon: "file-text" },
  },
  /** Заявка покупателя у магазина (D-124): новая → связались → оформили / отказ. */
  request: {
    new: { tone: "pending", icon: "clock" },
    contacted: { tone: "neutral", icon: "phone" },
    converted: { tone: "good", icon: "circle-check" },
    declined: { tone: "neutral", icon: "circle-x" },
  },
} as const satisfies {
  contract: Record<(typeof CONTRACT_STATUSES)[number], StatusLook>;
  installment: Record<InstallmentStatus, StatusLook>;
  payment: Record<PaymentRecordStatus, StatusLook>;
  org: Record<(typeof ORG_STATUSES)[number], StatusLook>;
  schedule: Record<ScheduleStatus, StatusLook>;
  guarantor: Record<GuarantorStatus, StatusLook>;
  request: Record<RequestStatus, StatusLook>;
};

export type StatusKind = keyof typeof STATUS_LOOK;
export type StatusOf<K extends StatusKind> = keyof (typeof STATUS_LOOK)[K] & string;

/** Все статусы каждого вида — по ним тест полноты сверяет таблицу со схемой базы. */
export const STATUS_LISTS = {
  contract: CONTRACT_STATUSES,
  installment: INSTALLMENT_STATUSES,
  payment: PAYMENT_RECORD_STATUSES,
  org: ORG_STATUSES,
  schedule: SCHEDULE_STATUSES,
  guarantor: GUARANTOR_STATUSES,
  request: REQUEST_STATUSES,
} as const satisfies { [K in StatusKind]: readonly StatusOf<K>[] };

export function statusLook<K extends StatusKind>(kind: K, status: StatusOf<K>): StatusLook {
  return (STATUS_LOOK[kind] as Record<string, StatusLook>)[status] as StatusLook;
}
