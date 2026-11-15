// Уведомления (docs/06, D-131, D-133): push магазину о новой заявке (E3.12),
// напоминания покупателю о платежах (E1.7) и настройки уведомлений. Номера и
// паспорта в push не бывает: имя покупателя — только клиента магазина (D-111);
// в напоминании покупателю — только магазин, сумма и дата (экран блокировки
// видят родственники, 06 §2), сумма — если покупатель её не скрыл.
import { NOTIFICATIONS } from "@rasrochka/rules";
import { count, list } from "../format";

/** Строка напоминания: магазин, остаток к оплате (null — суммы скрыты), продавец. */
export interface ReminderLine {
  store: string;
  amount: string | null;
  seller: string | null;
}

/** Что известно о напоминании: код (docs/06 §2), срок платежа, дни просрочки. */
export interface ReminderInfo {
  code: string;
  /** «20 ноября». */
  date: string;
  /** Дней после срока (для overdue.*). */
  days: number;
  lines: readonly ReminderLine[];
}

const q = (store: string) => `«${store}»`;
const sum = (amount: string | null) => (amount ? ` ${amount}` : "");
const days = (n: number) => count(n, "день", "дня", "дней");
/** «Электроника» — 7 100 ₽, «Мебель» — 5 000 ₽ (или только магазины). */
const stores = (lines: readonly ReminderLine[]) =>
  list(lines.map((l) => (l.amount ? `${q(l.store)} — ${l.amount}` : q(l.store))));

function reminderBody(r: ReminderInfo): string {
  const [one] = r.lines;
  if (r.lines.length > 1 || one === undefined) {
    if (r.code === "payment.reminder_before") return `${r.date} платежи: ${stores(r.lines)}`;
    if (r.code === "payment.due_today") return `Сегодня платежи: ${stores(r.lines)}`;
    if (r.code === "overdue.d1") return `Вчера были платежи: ${stores(r.lines)}`;
    return `Платежи ждём уже ${days(r.days)}: ${stores(r.lines)}`;
  }
  switch (r.code) {
    case "payment.reminder_before":
      return one.seller
        ? `${one.seller} из ${q(one.store)} напоминает: ${r.date} платёж${sum(one.amount)}`
        : `${q(one.store)} напоминает: ${r.date} платёж${sum(one.amount)}`;
    case "payment.due_today":
      return `Сегодня платёж${sum(one.amount)} в ${q(one.store)}`;
    case "overdue.d1":
      return `Вчера был платёж${sum(one.amount)} в ${q(one.store)}. Если уже оплатили — магазин отметит его.`;
    case "overdue.d3":
    case "overdue.d7":
      return `Платёж в ${q(one.store)} ждём уже ${days(r.days)}.${
        one.amount ? ` Остаток к оплате ${one.amount}.` : ""
      }${r.code === "overdue.d7" ? " Если сейчас трудно — свяжитесь с магазином." : ""}`;
    default:
      return `Платёж в ${q(one.store)} ждём уже ${days(r.days)}. Пожалуйста, оплатите${sum(
        one.amount,
      )} или свяжитесь с магазином.`;
  }
}

/** SMS в один сегмент: суть и имя магазина, обрезанное под предел. */
function reminderSms(r: ReminderInfo, max: number): string {
  const [one] = r.lines;
  const text = (store: string) => {
    if (r.lines.length > 1 || one === undefined) {
      const total = r.lines.length;
      if (r.code === "payment.reminder_before")
        return `${r.date} ${count(total, "платёж", "платежа", "платежей")}. График — в приложении`;
      if (r.code === "payment.due_today")
        return `Сегодня ${count(total, "платёж", "платежа", "платежей")} по рассрочке. График — в приложении`;
      return `Ждём ${count(total, "платёж", "платежа", "платежей")} по рассрочке. График — в приложении`;
    }
    if (r.code === "payment.due_today") return `Сегодня платёж${sum(one.amount)} в ${q(store)}`;
    if (r.code === "payment.reminder_before")
      return `${r.date} платёж${sum(one.amount)} в ${q(store)}`;
    return `Платёж${sum(one.amount)} в ${q(store)} ждём ${days(r.days)}`;
  };
  const full = text(one?.store ?? "");
  if (full.length <= max || one === undefined || r.lines.length > 1) return full.slice(0, max);
  const room = one.store.length - (full.length - max) - 1;
  return room > 0 ? text(`${one.store.slice(0, room)}…`) : full.slice(0, max);
}

export const notifications = {
  /** Push сотруднику магазина: новая заявка с товара или с витрины (06 §3 application.new). */
  requestNew: {
    title: "Новая заявка",
    /** «Диван «Мадрид» · Мурад А.», «С витрины магазина · Покупатель с витрины». */
    body: (product: string | null, buyer: string | null) =>
      `${product ?? "С витрины магазина"} · ${buyer ?? "Покупатель с витрины"}`,
  },
  /** Напоминания покупателю о платежах (06 §2, E1.7). */
  reminders: {
    title: (code: string) =>
      code === "payment.reminder_before"
        ? "Скоро платёж"
        : code === "payment.due_today"
          ? "Сегодня платёж"
          : "Платёж по рассрочке",
    body: reminderBody,
    sms: reminderSms,
  },
  /**
   * Утренняя сводка сотруднику (06 §3 digest.daily, D-134): только цифры
   * магазина, без имён покупателей. Нечего сказать — push не уходит.
   */
  digest: {
    title: "Сегодня в магазине",
    body: (d: { due: number; dueSum: string; overdue: number; overdueSum: string }) =>
      [
        d.due > 0
          ? `Ждём ${count(d.due, "платёж", "платежа", "платежей")} на ${d.dueSum}.`
          : "Сегодня платежей по графику нет.",
        d.overdue > 0
          ? `Просрочено: ${count(d.overdue, "рассрочка", "рассрочки", "рассрочек")} на ${d.overdueSum}.`
          : null,
      ]
        .filter(Boolean)
        .join(" "),
  },
  /**
   * Поручителю о просрочке (06 §2 guarantor.overdue, D-120, D-134): магазин и
   * дни; без имени покупателя и сумм — экран блокировки видят другие. Подробности
   * — в окне «Вы поручитель» после входа.
   */
  guarantor: {
    title: "Вы поручитель",
    body: (store: string, n: number) =>
      `По рассрочке в ${q(store)}, где вы поручитель, платёж ждём уже ${days(n)}. Подробности — в приложении.`,
  },
  /**
   * Запрос подтверждения договора покупателю (D-142): магазин и номер, без сумм
   * — экран блокировки видят другие. Условия — в окне подтверждения.
   */
  contractConfirm: {
    title: "Подтвердите договор",
    body: (store: string, number: string) =>
      `В ${q(store)} оформлена рассрочка ${number}. Проверьте условия и подтвердите.`,
  },
  /** Что человек выключает сам (NOTIFICATION_PREFS_BY_APP). */
  prefs: {
    title: "Уведомления",
    "application.new": "Новые заявки",
    "application.newHint": "Push, когда покупатель оставил заявку с витрины",
    "digest.daily": "Утренняя сводка",
    "digest.dailyHint": `В ${NOTIFICATIONS.digestHour}:00 — сколько платежей ждём сегодня и сколько просрочено`,
    "payment.reminder_before": "Напоминать заранее",
    "payment.reminder_beforeHint": (n: number) =>
      `За ${days(n)} до платежа. В день платежа напомним всё равно`,
    "notifications.amounts": "Показывать суммы",
    "notifications.amountsHint":
      "Выключите, если телефон видят другие: будет «Сегодня платёж в магазине»",
    saveError: "Не удалось сохранить. Проверьте связь и попробуйте ещё раз.",
  },
  api: {
    unknownCode: "Такой настройки уведомлений нет",
    clientOnly: "Только в приложении покупателя",
  },
} as const;
