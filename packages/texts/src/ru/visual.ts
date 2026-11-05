// Картинки вместо стен текста (цикл 10): подписи точек, полос и мини-графиков,
// текст для экранного диктора. Логика — packages/core/src/visual, цвета — тона
// packages/tokens, рисуют веб (apps/web/src/components/charts) и приложения
// (packages/ui-native/src/rasrochka).
import { plural } from "../format";

const payments = (n: number) => plural(n, "платежа", "платежей", "платежей");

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
    sparkLabel: (days: number, total: string, best: string) =>
      `Пришло за ${days} дней: всего ${total}, больше всего за день — ${best}`,
    sparkEmpty: (days: number) => `За ${days} дней платежей не было`,
  },
  /** Карточка клиента: история платежей точками. */
  history: {
    title: "Платежи в этом магазине",
    label: (onTime: number, late: number, overdue: number) =>
      `Вовремя ${onTime}, с опозданием ${late}, просрочено ${overdue}`,
    empty: "Наступивших платежей ещё не было",
  },
} as const;
