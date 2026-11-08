// Подписи статусов (цикл 12) — то, что пишет пилюля статуса. Тон и иконка —
// STATUS_LOOK в packages/rules; подпись — здесь, одна на веб и приложения.
// Старые группы (t.contracts.status, t.domain.orgStatus, t.payments.status,
// t.buyer.paymentStatus, t.native.status) ссылаются сюда, а не повторяют слова.

export const status = {
  /** contracts.status. */
  contract: {
    draft: "Черновик",
    awaiting_signature: "Ждёт подтверждения",
    active: "Действует",
    completed: "Погашен",
    cancelled: "Отменён",
    returned: "Товар возвращён",
    // Пока только прощение всего остатка (D-083); «безнадёжный» — с 1.25, свой вид операции.
    written_off: "Прощён",
  },
  /** installments.status — строка графика. */
  installment: {
    upcoming: "Впереди",
    due: "Сегодня",
    partial: "Частично",
    paid: "Оплачен",
    overdue: "Просрочен",
    waived: "Списан",
    cancelled: "Отменён",
  },
  /** payments.status — как платёж видит магазин. */
  payment: {
    confirmed: "Принят",
    pending: "Ждёт подтверждения",
    rejected: "Отклонён",
    reversed: "Сторно",
  },
  /** payments.status — как платёж видит покупатель. */
  buyerPayment: {
    pending: "На проверке у магазина",
    confirmed: "Принято",
    rejected: "Магазин не нашёл платёж",
    reversed: "Отменён",
  },
  /** orgs.status. */
  org: {
    pending: "На проверке",
    active: "Работает",
    suspended: "Приостановлен",
    blocked: "Заблокирован",
    rejected: "Заявка отклонена",
  },
  /** Платёж в графике так, как его видит человек (SCHEDULE_STATUSES). */
  schedule: {
    paid: "Оплачен",
    today: "Сегодня",
    next: "Ближайший",
    future: "Будущий",
    overdue: "Просрочка",
    partial: "Оплачен частично",
    pending: "Проверяется магазином",
    moved: "Перенесён",
    closed: "Закрыта",
    refunded: "Возврат",
  },
} as const;
