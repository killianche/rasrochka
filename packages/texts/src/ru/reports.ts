// «Отчёты» (docs/08 §«Отчёты»; 11.11.2026 — «расширенная и качественная
// аналитика»): портфель, поступления против графика, платежи вовремя, новые
// рассрочки, возраст долга, сотрудники за месяц. Слов «процент», «ставка»
// нет: доля — знаком «%», как в «+12 % к прошлым двум неделям».
import { count } from "../format";

export const reports = {
  /** Ссылка с «Сегодня». */
  open: "Отчёты",
  /** Ссылка в шапке «Отчётов» на прогноз по графику (с «Сегодня» его убрали, этап 4 «Сейфа»). */
  forecast: "Придёт по графику",
  owed: "Должны магазину",
  /** «12 рассрочек · 9 клиентов» */
  owedSub: (contracts: number, clients: number) =>
    `${count(contracts, "рассрочка", "рассрочки", "рассрочек")} · ${count(clients, "покупатель", "покупателя", "покупателей")}`,
  overdue: "Просрочено",
  /** «11 % долга · 3 договора» */
  overdueSub: (share: number, contracts: number) =>
    `${share} % остатка · ${count(contracts, "договор", "договора", "договоров")}`,
  onTime: "Платят вовремя",
  /** «за 90 дней · 40 платежей» */
  onTimeSub: (days: number, n: number) =>
    `за ${count(days, "день", "дня", "дней")} · ${count(n, "платёж", "платежа", "платежей")}`,
  onTimeEmpty: "Сроков ещё не было",
  /** FINANCE.md §4.4: оплачено по платежам со сроком с 1-го по вчера (разбор «Сейфа» 5а). */
  month: "Собрали по графику",
  /** «из 28 600 ₽ по графику с 1-го по вчера» */
  monthSub: (scheduled: string) => `из ${scheduled} по графику с 1-го по вчера`,
  monthNoPlan: "С 1-го по вчера по графику платить было некому",
  /** «Пришло с 1-го 26 690 ₽: платежи 23 700 ₽, взносы 2 990 ₽» */
  monthCame: (total: string, payments: string, down: string) =>
    `Пришло с 1-го ${total}: платежи ${payments}, взносы ${down}`,
  collected: {
    title: "Поступления по месяцам",
    sub: "Пришло и сколько ждали по графику",
    came: "Пришло",
    planned: "По графику",
    /** Для диктора: «ноябрь: пришло 150 000 ₽, по графику 120 000 ₽» */
    part: (month: string, came: string, planned: string) =>
      `${month}: пришло ${came}, по графику ${planned}`,
    label: (parts: readonly string[]) => `Поступления по месяцам. ${parts.join("; ")}`,
  },
  punctual: {
    title: "Как платят",
    onTime: "Вовремя",
    late: "С опозданием",
    unpaid: "Ещё не оплачено",
    /** «Вовремя: 30 платежей» */
    part: (name: string, n: number) => `${name}: ${count(n, "платёж", "платежа", "платежей")}`,
  },
  fresh: {
    title: "Новые рассрочки",
    /** «5 рассрочек на 320 000 ₽ за полгода» */
    sub: (n: number, amount: string) =>
      `${count(n, "рассрочка", "рассрочки", "рассрочек")} на ${amount} за полгода`,
  },
  aging: "Просрочено по срокам",
  staff: {
    /** «Сотрудники · ноябрь» */
    title: (month: string) => `Сотрудники · ${month}`,
    noName: "Без имени",
    /** «принял 12 платежей · 150 000 ₽» */
    accepted: (n: number, amount: string) =>
      `принял ${count(n, "платёж", "платежа", "платежей")} · ${amount}`,
    /** «оформил 3 рассрочки · 120 000 ₽» */
    sold: (n: number, amount: string) =>
      `оформил ${count(n, "рассрочку", "рассрочки", "рассрочек")} · ${amount}`,
    empty: "В этом месяце платежей и новых рассрочек пока нет",
  },
  /**
   * Месяц в «Сейфе» (этап 8, FINANCE.md §4.4, макет ux2/smes/6-report): пять ответов —
   * собрали по графику, пришло, просрочено по срокам, ждём до конца месяца, должны.
   */
  seyf: {
    asOf: (day: string) => `отчёт на ${day}`,
    collected: "Собрали по графику",
    collectedRange: (from: string, to: string) => `платежи ${from}–${to}`,
    collectedOf: (sum: string, share: number) => `из ${sum} по графику · ${share} %`,
    noPlan: "С 1-го числа по вчера платежей по графику не было",
    paid: "оплачен",
    partly: (sum: string) => `внесено ${sum}`,
    unpaid: "не оплачен",
    morePeople: (n: number) => `и ещё ${count(n, "человек", "человека", "человек")}`,
    todayLater: "Сегодняшние платежи войдут сюда завтра.",
    lastMonth: (month: string, paid: string, plan: string, share: number) =>
      `В ${month} собрали ${paid} из ${plan} — ${share} %.`,
    came: (month: string) => `Пришло в ${month}`,
    cameRange: (from: string, to: string) => `${from}–${to}`,
    cameSplit: (payments: string, down: string) =>
      `платежи ${payments} + взносы ${down} · все деньги, что принял магазин`,
    late: "Просрочено",
    lateWhen: (day: string, people: number) =>
      `на ${day} · ${count(people, "чел.", "чел.", "чел.")}`,
    lateNone: "Просрочки нет",
    buckets: ["до 2 недель", "15–30 дней", "больше месяца"] as const,
    bucketPeople: (names: readonly string[]) =>
      names.length <= 3
        ? names.join(", ")
        : `${names.slice(0, 2).join(", ")} и ещё ${names.length - 2}`,
    wait: (until: string) => `Ждём до ${until}`,
    waitRange: (from: string, to: string) => `${from}–${to}`,
    waitText: "неоплаченные платежи по графику, вместе с сегодняшними.",
    waitLate: (sum: string, people: number) =>
      ` Из них ${sum} — у ${count(people, "человека", "человек", "человек")} с просрочкой.`,
    owed: "Должны магазину",
    owedWho: "всего у людей",
    owedText: (contracts: number, people: number) =>
      `остаток по ${count(contracts, "открытому договору", "открытым договорам", "открытым договорам")} у ${count(people, "человека", "человек", "человек")}`,
    issued: (month: string) => `Выдано в ${month}`,
    issuedValue: (n: number) => count(n, "договор", "договора", "договоров"),
    financed: "В рассрочку по новым",
    financedNote: "цена − взнос",
    closed: (month: string) => `Закрыто в ${month}`,
    closedValue: (n: number) => count(n, "договор", "договора", "договоров"),
  },
} as const;
