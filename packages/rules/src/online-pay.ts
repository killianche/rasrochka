// Онлайн-оплата взноса (фаза 4, п. 1, D-135): ЮKassa магазина, деньги сразу на
// его счёт (D-015). База читает то же через app_rule('onlinePay.…') (sqlRules),
// API, кабинет и приложение покупателя — отсюда.
//
//   «Не меньше 100 ₽ за раз»                → ONLINE_PAY.minKop: 10_000
//   «Чаще пробовать оплатить»               → ONLINE_PAY.startsPerHour
//   «Сверять висящие чаще»                  → ONLINE_PAY.reconcile.afterMinutes

/** Провайдеры: настоящий и выдуманный (демо и тесты, только ONLINE_PAY_FAKE=1). */
export const ONLINE_PAY_PROVIDERS = ["yookassa", "fake"] as const;
export type OnlinePayProvider = (typeof ONLINE_PAY_PROVIDERS)[number];

/** Статус попытки оплаты (online_payments.status, 0077). */
export const ONLINE_PAY_STATUSES = ["new", "pending", "succeeded", "canceled", "failed"] as const;
export type OnlinePayStatus = (typeof ONLINE_PAY_STATUSES)[number];

/** Почему деньги пришли, а в график не легли (online_payments.problem). */
export const ONLINE_PAY_PROBLEMS = [
  "exceeds_remaining",
  "contract_closed",
  "amount_mismatch",
  "over_next",
  /** Тестовый платёж провайдера там, где деньги настоящие (прод). */
  "test_payment",
  /** Провести не удалось (сбой разнесения) — разобраться владельцу. */
  "apply_failed",
] as const;
export type OnlinePayProblem = (typeof ONLINE_PAY_PROBLEMS)[number];

export const ONLINE_PAY = {
  /** Наименьшая сумма онлайн-оплаты, копеек (1 ₽ — как у ЮKassa). */
  minKop: 100,
  /** Сколько попыток оплаты покупатель может начать за час (каждая — запрос к ЮKassa магазина). */
  startsPerHour: 10,
  reconcile: {
    /** Висящую попытку проверяем у провайдера не раньше, чем через столько минут. */
    afterMinutes: 10,
    /** …и не дольше стольких дней (у ЮKassa неоплаченный платёж отменяется сам). */
    days: 2,
    /** Сколько попыток за один проход. */
    batch: 50,
  },
  /** Приложение покупателя спрашивает статус после возврата: раз в столько секунд… */
  pollSeconds: 3,
  /** …и столько раз, потом — «Платёж проходит, обновим позже». */
  pollTimes: 20,
} as const;
