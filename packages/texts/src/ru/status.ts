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
    reversed: "Отменён",
  },
  /** payments.status — как платёж видит покупатель. */
  buyerPayment: {
    confirmed: "Принято",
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
  /** Поручитель договора (GUARANTOR_STATUSES, D-120). */
  guarantor: {
    invited: "Ждёт согласия",
    confirmed: "Согласился",
    declined: "Отказался",
    paper: "На бумаге",
  },
  /** Заявка у магазина (REQUEST_STATUSES, D-124); покупателю — t.requests.mine.status. */
  request: {
    new: "Новая",
    contacted: "Связались",
    converted: "Оформили",
    declined: "Отказ",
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
    down: "Взнос",
  },
} as const;
