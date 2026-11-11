// Картинки вместо стен текста (цикл 10): подписи точек, полос и мини-графиков,
// текст для экранного диктора. Логика — packages/core/src/visual, цвета — тона
// packages/tokens, рисуют веб (apps/web/src/components/charts) и приложения
// (packages/ui-native/src/rasrochka).
import { plural } from "../format";

const payments = (n: number) => plural(n, "платежа", "платежей", "платежей");

/** С чем сравниваем: мини-график «Сегодня» — две недели, плитки админки — неделя. */
export type ChangePeriod = "twoWeeks" | "week";
const CHANGE_TO = { twoWeeks: "к прошлым двум неделям", week: "к прошлой неделе" } as const;
const CHANGE_SAME = {
  twoWeeks: "как за прошлые две недели",
  week: "как на прошлой неделе",
} as const;
const CHANGE_NEW = {
  twoWeeks: "за прошлые две недели не было",
  week: "на прошлой неделе не было",
} as const;

export const visual = {
  /** Точка графика: статус для диктора и подсказки. */
  dot: {
    paid: "оплачен",
    paidLate: "оплачен с опозданием",
    partial: "оплачен частично",
    overdue: "просрочен",
    today: "срок сейчас",
    upcoming: "впереди",
    forgiven: "прощён магазином",
    cancelled: "отменён",
    moved: "перенесён",
  },
  /** «5 декабря — 6 000 ₽, просрочен». */
  dotLabel: (date: string, amount: string, status: string, moved: boolean) =>
    `${date} — ${amount}, ${status}${moved ? ", перенесён" : ""}`,
  /** Подпись ленты для диктора: «Платежей 6: оплачено 4, просрочен 1, впереди 1». */
  ribbonLabel: (total: number, parts: string[]) => `Платежей ${total}: ${parts.join(", ")}`,
  ribbonPart: {
    paid: (n: number) => `оплачено ${n}`,
    paidLate: (n: number) => `с опозданием ${n}`,
    partial: (n: number) => `частично ${n}`,
    overdue: (n: number) => `просрочено ${n}`,
    today: (n: number) => `срок сейчас ${n}`,
    upcoming: (n: number) => `впереди ${n}`,
    forgiven: (n: number) => `прощено ${n}`,
    cancelled: (n: number) => `отменено ${n}`,
  },
  /** Полоса: «Оплачено 4 из 6 платежей». */
  progressCount: (paid: number, total: number) => `Оплачено ${paid} из ${total} ${payments(total)}`,
  /** «32 000 из 48 000 ₽». */
  progressMoney: (paid: string, total: string) => `${paid} из ${total}`,
  progressClosed: "Оплачено полностью",
  progressCancelled: "Договор отменён — платить не нужно",
  progressReturned: "Возврат — график закрыт",
  /** Легенда ленты (кабинет, договор). */
  legend: {
    paid: "оплачен",
    late: "с опозданием",
    partial: "оплачен частично",
    overdue: "просрочен",
    today: "сейчас",
    upcoming: "впереди",
    moved: "перенесён",
    forgiven: "прощён",
  },
  /** «Было / станет» мини-лентами (операции E1.9). */
  before: "Было",
  after: "Станет",
  /** «Сегодня» у магазина. */
  today: {
    title: "Сегодня по графику",
    received: (amount: string) => `пришло ${amount}`,
    expected: (amount: string) => `ждём ещё ${amount}`,
    ring: (received: string, waiting: string) => `Сегодня пришло ${received}, ждём ещё ${waiting}`,
    nothingDue: "Сегодня никто не должен платить по графику",
    allIn: "Всё, что ждали сегодня, пришло",
    overdueTitle: "Просрочено сейчас",
    overdueCount: (n: number) => `${n} ${plural(n, "договор", "договора", "договоров")}`,
    overdueNone: "Просрочки нет",
    spark: (days: number) => `Пришло за ${days} дней`,
    /** Подвал героя (редизайн 10.11.2026): «За 14 дней». */
    hero14: (days: number) => `За ${days} дней`,
    sparkLabel: (days: number, total: string, best: string) =>
      `Пришло за ${days} дней: всего ${total}, больше всего за день — ${best}`,
    sparkEmpty: (days: number) => `За ${days} дней платежей не было`,
    /** Пунктир — прошлый период той же длины (цикл 11). */
    sparkPrevious: "пунктир — прошлые две недели",
  },
  /**
   * Изменение к прошлому периоду: «+12 % к прошлым двум неделям». Это доля
   * прихода, а не надбавка: слова «процент» нет, знак «%» — как в Stripe.
   */
  change: {
    up: (share: number, period: ChangePeriod) => `+${share} % ${CHANGE_TO[period]}`,
    down: (share: number, period: ChangePeriod) => `−${share} % ${CHANGE_TO[period]}`,
    same: (period: ChangePeriod) => CHANGE_SAME[period],
    new: (period: ChangePeriod) => CHANGE_NEW[period],
  },
  /** Столбики (прогноз): подпись для диктора. */
  bars: {
    label: (title: string, parts: string[]) => `${title}: ${parts.join("; ")}`,
    part: (label: string, amount: string) => `${label} — ${amount}`,
    empty: (label: string) => `${label} — нет платежей`,
  },
  /** Полоса возраста долга. */
  aging: {
    label: (total: string, parts: string[]) => `Просрочено ${total}: ${parts.join("; ")}`,
  },
  /** Полоски «кто сколько принял». */
  staffBars: (parts: string[]) => `Кто сколько принял: ${parts.join("; ")}`,
  /** «Касса» (цикл 13): доли по способам полосками. */
  methodBars: (parts: string[]) => `Чем заплатили: ${parts.join("; ")}`,
  /** Плитка с мини-графиком (обзор админки). */
  tile: {
    fewData: "Пока мало данных для графика",
    label: (title: string, value: string, change: string) => `${title}: ${value}, ${change}`,
    weeks: (n: number) => `за ${n} ${plural(n, "неделю", "недели", "недель")}`,
  },
  /** Карточка клиента: история платежей точками. */
  history: {
    title: "Платежи в этом магазине",
    label: (onTime: number, late: number, overdue: number) =>
      `Вовремя ${onTime}, с опозданием ${late}, просрочено ${overdue}`,
    empty: "Наступивших платежей ещё не было",
  },
} as const;
