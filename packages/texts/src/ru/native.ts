// Тексты компонентов приложений (packages/ui-native): общие состояния,
// статусы платежей и договоров, подписи для экранного диктора.
import { count } from "../format";
import { common } from "./common";
import { status } from "./status";

export const native = {
  errorBoundary: {
    title: "Что-то пошло не так",
    text: "Мы уже знаем об ошибке. Попробуйте ещё раз.",
  },
  back: common.back,
  clearSearch: "Очистить поиск",
  /** Поля форм (packages/ui-native FormFields, цикл 10). */
  fields: {
    pick: "Выбрать",
    pickDate: common.pickDate,
    prevMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as const,
    done: "Готово",
  },
  loading: common.loadingShort,
  loadError: {
    title: common.loadFailed,
    text: "Проверьте интернет и попробуйте ещё раз",
  },
  /** Статусы платежа и договора — StatusPill. */
  status: status.schedule,
  /** То же строчными — для диктора в строке графика. */
  scheduleStatus: {
    paid: "оплачен",
    next: "ближайший",
    future: "будущий",
    overdue: "просрочен",
    partial: "оплачен частично",
    down: "первый взнос",
  },
  schedule: {
    title: "График платежей",
    paidOf: (paid: string, total: string) => `Оплачено ${paid} из ${total}`,
    /** Для диктора у полосы со взносом (D-103): «в том числе взнос 7 499 рублей». */
    downIncluded: (down: string) => `в том числе взнос ${down}`,
    /** Строка графика: часть списал магазин — «списано 2 000 ₽». */
    waived: (sum: string) => `списано ${sum}`,
    /** Строка оплачена позже срока (карточка в приложении магазина): «с опозданием 5 дн.». */
    paidLate: (days: number) => `с опозданием ${days} дн.`,
    paidLateSpoken: (days: number) => `оплачен с опозданием ${count(days, "день", "дня", "дней")}`,
    /** Пилюля просроченной строки: «Просрочка 12 дн.». */
    overdueDays: (days: number) => `Просрочка ${days} дн.`,
  },
  contract: {
    overdue: "просрочка",
    nextPayment: (date: string, amount: string) => `следующий платёж ${date}, ${amount}`,
    remaining: (amount: string) => `осталось ${amount}`,
  },
} as const;
