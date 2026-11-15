// Снимок для виджета iOS и Live Activity (фаза 4, п. 3, D-138): что лежит в
// App Group и что видно на «Домой» и на экране блокировки. Источник — тот же
// ответ «Рассрочки» (`GET /v1/me/contracts`), что у «Главной»; деньги не
// пересчитываем — суммы и даты приходят с сервера.
//
// Приватность (D-133): «Показывать суммы» выключено или настройка не
// загрузилась — суммы в снимке нет вовсе (amountKop и text.amount — null),
// чтобы Swift-код не мог показать её по ошибке.
import type { GetNotificationPrefsResponse } from "@rasrochka/api-client";
import { addDays, CLIENT, clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { MyContractRow, MyContracts } from "@/api/queries";
import { day, rub } from "@/format";
import { WIDGET } from "./ids";

const W = t.buyer.widget;
const CLOSED: readonly string[] = CLIENT.closedStatuses;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface WidgetSnapshot {
  v: 1;
  /** Ближайший платёж; просрочка; платить нечего. */
  kind: "next" | "overdue" | "none";
  /** YYYY-MM-DD: срок ближайшего платежа (next) или день, с которого просрочка (overdue). */
  date: string | null;
  /** Копейки; null — суммы не показываем. */
  amountKop: number | null;
  /** Магазин; null — несколько магазинов (stores > 1) или платить нечего. */
  store: string | null;
  /** Сколько магазинов в этом платеже или просрочке. */
  stores: number;
  /** Сколько рассрочек действует. */
  installments: number;
  /** Срок прошёл, просрочки ещё нет (льготные дни). */
  late: boolean;
  /** Куда ведёт касание: договор или «Рассрочки». */
  url: string;
  /** Готовые строки: Swift только рисует. */
  text: {
    /** «5 декабря»; при просрочке — «Срок был 4 ноября». */
    date: string | null;
    amount: string | null;
    store: string | null;
    installments: string;
    /** Одна строка экрана блокировки — без суммы всегда. */
    inline: string;
  };
  /** Когда записан (ISO). */
  updatedAt: string;
}

export type NotificationPrefs = GetNotificationPrefsResponse;

/** «Показывать суммы» включено — и настройка точно загружена. */
export function amountsShown(prefs: NotificationPrefs | undefined): boolean {
  return prefs?.items.find((i) => i.code === "notifications.amounts")?.enabled === true;
}

/** Ссылка из виджета: схема приложения + адрес окна из реестра (D-115). */
export function widgetUrl(contractId: string | null): string {
  const href =
    contractId && UUID.test(contractId)
      ? clientHref("contract", { id: contractId })
      : clientHref("installments");
  return `${WIDGET.scheme}://${href.replace(/^\//, "")}`;
}

export interface SnapshotInput {
  data: MyContracts;
  prefs: NotificationPrefs | undefined;
  /** Сегодня по бизнес-поясу, YYYY-MM-DD. */
  today: string;
  now: Date;
}

const storeCount = (rows: readonly MyContractRow[]) => new Set(rows.map((c) => c.store.id)).size;

/** Снимок по ответу «Рассрочки»: те же правила героя, что на «Главной». */
export function buildWidgetSnapshot({ data, prefs, today, now }: SnapshotInput): WidgetSnapshot {
  const { summary, contracts } = data;
  const open = contracts.filter((c) => !CLOSED.includes(c.status));
  const active = open.filter((c) => c.status === "active");
  const shown = amountsShown(prefs);
  const base = {
    v: 1 as const,
    installments: active.length,
    updatedAt: now.toISOString(),
  };
  const texts = (
    kind: WidgetSnapshot["kind"],
    date: string | null,
    amountKop: number | null,
    store: string | null,
    n: number,
    late = false,
  ): WidgetSnapshot["text"] => {
    const when = date ? day(date) : null;
    // Просрочка и льготные дни — «Срок был 4 ноября».
    const past = kind === "overdue" || late;
    const dateText = when && past ? W.since(when) : when;
    return {
      date: dateText,
      amount: amountKop === null ? null : rub(amountKop),
      store: store ?? (n > 1 ? W.stores(n) : null),
      installments: W.installments(active.length),
      inline: when ? (past ? W.since(when) : W.inlineNext(when)) : W.noneTitle,
    };
  };

  // Просрочка — главное (как герой «Главной», цикл 12).
  const overdue = open.filter((c) => c.overdueKop > 0);
  if (overdue.length > 0) {
    const stores = storeCount(overdue);
    const one = overdue.length === 1 ? (overdue[0] as MyContractRow) : null;
    const maxDays = Math.max(...overdue.map((c) => c.overdueDays));
    const date = addDays(today, -maxDays);
    const amountKop = shown ? summary.overdueKop : null;
    const store = stores === 1 ? (overdue[0] as MyContractRow).store.name : null;
    return {
      ...base,
      kind: "overdue",
      date,
      amountKop,
      store,
      stores,
      late: false,
      url: widgetUrl(one?.id ?? null),
      text: texts("overdue", date, amountKop, store, stores),
    };
  }

  const next = summary.next;
  if (next) {
    // Платёж в тот же день в нескольких договорах — общий итог и «2 магазина».
    const sameDay = active.filter((c) => c.nextDueDate === next.date && c.nextDueKop !== null);
    const several = sameDay.length > 1;
    const stores = several ? storeCount(sameDay) : 1;
    const totalKop = several
      ? sameDay.reduce((sum, c) => sum + (c.nextDueKop as number), 0)
      : next.amountKop;
    const amountKop = shown ? totalKop : null;
    const store = stores === 1 ? next.store : null;
    return {
      ...base,
      kind: "next",
      date: next.date,
      amountKop,
      store,
      stores,
      late: next.late,
      url: widgetUrl(several ? null : next.contractId),
      text: texts("next", next.date, amountKop, store, stores, next.late),
    };
  }

  return {
    ...base,
    kind: "none",
    date: null,
    amountKop: null,
    store: null,
    stores: 0,
    late: false,
    url: widgetUrl(null),
    text: texts("none", null, null, null, 0),
  };
}

/** Одинаковы ли снимки по содержанию (время записи не считается). */
export function sameSnapshot(a: WidgetSnapshot | null, b: WidgetSnapshot | null): boolean {
  if (a === null || b === null) return a === b;
  return JSON.stringify({ ...a, updatedAt: "" }) === JSON.stringify({ ...b, updatedAt: "" });
}

// ---------------------------------------------------------------- Live Activity

/** Содержимое Live Activity «Платёж сегодня» (ContentState в Swift). */
export interface PaymentDayContent {
  title: string;
  store: string | null;
  amount: string | null;
  date: string;
  url: string;
}

export interface PaymentDayPlan {
  /** Договор (или «несколько») + дата: другой ключ — другая активность. */
  key: string;
  content: PaymentDayContent;
}

/**
 * Нужна ли Live Activity сейчас: только ближайший платёж со сроком сегодня и
 * без просрочки. Сумма — по тем же правилам, что в снимке.
 */
export function paymentDayPlan(
  snapshot: WidgetSnapshot | null,
  today: string,
): PaymentDayPlan | null {
  if (snapshot?.kind !== "next" || snapshot.date !== today) return null;
  return {
    key: `${snapshot.url}@${today}`,
    content: {
      title: W.today,
      store: snapshot.text.store,
      amount: snapshot.text.amount,
      date: today,
      url: snapshot.url,
    },
  };
}
