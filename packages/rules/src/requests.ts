// Заявка в магазин из карточки товара (витрина «итог», этап 2; D-105, D-107,
// D-111). Заявка — сигнал магазину: покупатель оставляет удобный срок, взнос,
// телефон и комментарий, магазин звонит или пишет в WhatsApp сам. Статусов
// покупателю нет; отметку «обработана» видит только магазин. База читает те же
// числа через app_rule('productRequests.…') (sql.ts).
//
//   «Пусть покупатель шлёт до 10 заявок в день»   → PRODUCT_REQUESTS.perBuyerDay
//   «Комментарий длиннее»                          → PRODUCT_REQUESTS.commentMax
//   «Архив сам — через 2 недели, а не 30 дней»     → PRODUCT_REQUESTS.autoArchiveDays
//   «Отмечать „обработана“ может и наблюдатель»    → requests.handle в permissions.ts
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

export const PRODUCT_REQUESTS = {
  /** Заявок от одного покупателя за скользящие 24 часа (все магазины). */
  perBuyerDay: 5,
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
  /** Тост «Заявка в архиве · Вернуть» висит столько, мс (D-109). */
  undoMs: 5_000,
} as const;
