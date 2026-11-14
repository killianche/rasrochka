// Заявка в магазин из карточки товара (витрина «итог», этап 2; D-105, D-107,
// D-111, D-122, D-124). Заявка — сигнал магазину: покупатель оставляет удобный
// срок, взнос, телефон и комментарий (с товара или с витрины магазина), магазин
// звонит или пишет в WhatsApp сам и отмечает статус: новая → связались →
// оформили / отказ. Покупатель видит статус, причину отказа — нет. База читает
// те же числа и переходы через app_rule('productRequests.…') (sql.ts).
//
//   «Пусть покупатель шлёт до 10 заявок в день»   → PRODUCT_REQUESTS.perBuyerDay
//   «Комментарий длиннее»                          → PRODUCT_REQUESTS.commentMax
//   «Архив сам — через 2 недели, а не 30 дней»     → PRODUCT_REQUESTS.autoArchiveDays
//   «Не больше 2 заявок в один магазин за день»     → PRODUCT_REQUESTS.perBuyerStoreDay
//   «Из „оформили“ можно вернуть в работу»           → REQUEST_STATUS_NEXT.converted
//   «Менять статус может и наблюдатель»              → requests.handle в permissions.ts
//   «Ещё причина отмены „Нашёл дешевле“»           → REQUEST_CANCEL_REASONS + t.requests.cancel.reasons

/**
 * Почему покупатель отменяет заявку (D-109): чипы в подтверждении, по желанию.
 * Магазину — «отменена покупателем»; причина — для статистики площадки.
 */
export const REQUEST_CANCEL_REASONS = ["bought_elsewhere", "changed_mind", "expensive"] as const;
export type RequestCancelReason = (typeof REQUEST_CANCEL_REASONS)[number];

/** Первый взнос в заявке: «Без взноса» или «Внесу часть» (сумму можно не указывать). */
export const REQUEST_DOWN_KINDS = ["none", "part"] as const;
export type RequestDownKind = (typeof REQUEST_DOWN_KINDS)[number];

/**
 * Статус заявки у магазина (D-122, D-124): новая → связались → оформили / отказ.
 * Покупатель видит статус («Отправлена», «Магазин связался», «Оформлено»,
 * «Отказ»), причину отказа видит только магазин. Отменённую покупателем не меняют.
 */
export const REQUEST_STATUSES = ["new", "contacted", "converted", "declined"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/**
 * Куда можно перевести заявку. «Оформили» — последний; из «Отказа» — снова «Связались»
 * (передумали). Вернуть в «Новую» нельзя: магазин уже видел заявку.
 */
export const REQUEST_STATUS_NEXT = {
  new: ["contacted", "converted", "declined"],
  contacted: ["converted", "declined"],
  converted: [],
  declined: ["contacted"],
} as const satisfies Record<RequestStatus, readonly RequestStatus[]>;

/** Можно ли перевести заявку из `from` в `to` (повтор того же — можно, ничего не меняет). */
export const requestStatusAllowed = (from: RequestStatus, to: RequestStatus): boolean =>
  from === to || (REQUEST_STATUS_NEXT[from] as readonly RequestStatus[]).includes(to);

export const PRODUCT_REQUESTS = {
  /** Заявок от одного покупателя за скользящие 24 часа (все магазины). */
  perBuyerDay: 5,
  /** Из них — в один магазин за скользящие 24 часа (анти-спам магазину). */
  perBuyerStoreDay: 3,
  /** Причина отказа у магазина (по желанию), символов. */
  declineReasonMax: 200,
  /** Длина комментария покупателя, символов. */
  commentMax: 300,
  /**
   * Заявка старше стольких дней уходит в архив покупателя сама (D-108). Пока
   * заявка не в архиве и не отменена — вторую на тот же товар не подать.
   */
  autoArchiveDays: 30,
  /** Свои заявки покупателя — последних столько. */
  buyerListMax: 100,
  /** Входящие магазина: страница (новые сверху, дальше — «Показать ещё»). */
  orgPageSize: 50,
  /** Больше за раз не отдаём, даже если попросили. */
  pageMax: 100,
  downKinds: REQUEST_DOWN_KINDS,
  cancelReasons: REQUEST_CANCEL_REASONS,
  statuses: REQUEST_STATUSES,
  statusNext: REQUEST_STATUS_NEXT,
  /** Тост «Заявка в архиве · Вернуть» висит столько, мс (D-109). */
  undoMs: 5_000,
} as const;
