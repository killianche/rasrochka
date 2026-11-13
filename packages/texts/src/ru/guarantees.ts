// Поручители (E2.4, D-120; 05 §6, 08 §1.2 «Я поручитель»): приложение
// покупателя (приглашение, «Я поручитель», плашки на «Главной») и кабинет
// магазина (статус поручителя, ожидание перед взносом). Мало текста, без
// «долг», «должник», «взыскание» (06 §стиль).
import { CONTRACTS } from "@rasrochka/rules";
import { count } from "../format";

export const guarantees = {
  /** Статус поручителя — одинаково в кабинете, приложении магазина и покупателя. */
  status: {
    invited: "Ждёт согласия",
    confirmed: "Согласился",
    declined: "Отказался",
    paper: "На бумаге",
  } as Record<string, string>,
  /** Приложение покупателя. */
  buyer: {
    plate: (buyer: string, store: string) => `${buyer} указал вас поручителем в «${store}»`,
    plateOpen: "Посмотреть",
    alert: (buyer: string, days: number) =>
      `Платёж ${buyer} просрочен на ${count(days, "день", "дня", "дней")}`,
    alertText: (store: string) => `Вы поручитель в «${store}». Поговорите с покупателем`,
    alertOpen: "Открыть",
    listTitle: "Я поручитель",
    listRow: (n: number) => `Я поручитель · ${n}`,
    listEmpty: "Вы ни за кого не поручились",
    lead: (buyer: string, store: string) => `${buyer} просит вас стать поручителем в «${store}»`,
    relation: (r: string) => `Вы для покупателя: ${r}`,
    goods: "Покупка",
    total: "Цена в рассрочку",
    down: "Взнос",
    toPay: "Осталось заплатить по графику",
    term: (months: number) => count(months, "месяц", "месяца", "месяцев"),
    termLabel: "Срок",
    schedule: "График",
    remaining: "Осталось",
    overdue: "Просрочка",
    overdueValue: (sum: string, days: number) => `${sum} · ${count(days, "день", "дня", "дней")}`,
    nextDue: "Ближайший платёж",
    ifLate: "Если покупатель не заплатит",
    ifLateText:
      "Магазин может попросить оплату у вас — не больше остатка по этому договору. Цена не растёт.",
    notify: `Если платёж просрочен на ${CONTRACTS.guarantorNotifyDays} дней, мы вам сообщим.`,
    privacy: "Других рассрочек покупателя вы не видите, он — ваших.",
    consent: "Текст согласия",
    confirm: "Я поручитель",
    confirming: "Отвечаем",
    decline: "Не согласен",
    declined: "Вы отказались. Пока договор не начат, можно передумать.",
    confirmed: "Вы поручитель по этому договору",
    gone: "Приглашение уже не действует",
    contractStatus: {
      awaiting_signature: "Ждёт подписи",
      active: "Идёт",
      completed: "Закрыт",
      returned: "Возврат",
      written_off: "Закрыт",
      cancelled: "Отменён",
    } as Record<string, string>,
  },
  /** Кабинет магазина. */
  web: {
    waitTitle: "Ждём согласия поручителя",
    waitHint: "Поручитель соглашается в своём приложении «Рассрочка». Взнос — после его согласия.",
    declinedHint:
      "Поручитель отказался. Пусть передумает в приложении или отмените договор и оформите заново.",
    beforeFix: "Согласится в приложении после фиксации условий",
  },
} as const;
