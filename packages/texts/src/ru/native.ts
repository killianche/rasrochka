// Тексты компонентов приложений (packages/ui-native): общие состояния,
// статусы платежей и договоров, подписи для экранного диктора.
import { common } from "./common";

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
  offline: {
    title: "Нет сети",
    updatedAt: (at: string) => `Показаны данные, обновлённые ${at}`,
    saved: "Показаны сохранённые данные",
  },
  /** Статусы платежа и договора — StatusPill. */
  status: {
    paid: "Оплачен",
    next: "Ближайший",
    future: "Будущий",
    overdue: "Просрочка",
    partial: "Оплачен частично",
    pending: "Проверяется магазином",
    closed: "Закрыта",
    refund: "Возврат",
  },
  /** То же строчными — для диктора в строке графика. */
  scheduleStatus: {
    paid: "оплачен",
    next: "ближайший",
    future: "будущий",
    overdue: "просрочен",
    partial: "оплачен частично",
  },
  schedule: {
    title: "График платежей",
    paidOf: (paid: string, total: string) => `Оплачено ${paid} из ${total}`,
  },
  contract: {
    overdue: "просрочка",
    nextPayment: (date: string, amount: string) => `следующий платёж ${date}, ${amount}`,
    remaining: (amount: string) => `осталось ${amount}`,
  },
} as const;
