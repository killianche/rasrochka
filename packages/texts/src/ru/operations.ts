// Операции над договором после подписи (E1.9, D-083): кабинет, приложение
// покупателя, SMS, лист PDF и журнал называют их одинаково — отсюда. Суммы
// приходят отформатированными (formatRub ядра), даты — formatDate.
// Слова — только «долг», «платёж», «остаток»; без «процент», «кредит», «пеня».
import { plural } from "../format";

export const operations = {
  /** Название операции — меню «Ещё», заголовок экрана, журнал, история покупателя. */
  title: {
    early_payoff: "Досрочное погашение",
    restructure: "Отсрочка",
    forgive: "Простить часть долга",
    return_partial: "Уменьшить цену",
    return_full: "Возврат товара",
  },
  /** Пункты меню «Ещё» в карточке договора. */
  menu: {
    open: "Ещё",
    label: "Ещё действия с договором",
    early_payoff: "Досрочное погашение",
    restructure: "Отсрочка",
    return: "Возврат товара",
    forgive: "Простить часть долга",
    cancel: "Отменить договор",
    cancelLate: "Прошло больше 24 часов — только возврат",
    cancelPaid: "Уже есть платежи — только возврат",
    cancelUntil: (time: string) => `Отменить можно до ${time}`,
  },
  /** Причины — коды OPERATION_REASONS (packages/rules). */
  reasons: {
    goodwill: "По доброй воле магазина",
    regular_client: "Постоянный клиент",
    hardship: "Трудности у клиента",
    force_majeure: "Форс-мажор",
    client_request: "Клиент попросил другой день платежа",
    defect: "Брак",
    agreed_return: "Исправный товар — магазин согласен принять",
    partial_goods: "Возвращена часть товара",
    death: "Смерть клиента",
    other: "Другое",
  } as Record<string, string>,
  page: {
    back: (number: string) => `Договор ${number}`,
    head: (client: string, remaining: string) => `${client} · осталось ${remaining}`,
    overdue: (amount: string) => `просрочено ${amount}`,
    fillIn: "Укажите сумму — покажем, что станет с графиком",
    reason: "Причина",
    reasonText: "Подробнее",
    /** Заявление «трудно платить» над формой отсрочки — короткой плашкой. */
    asking: "Покупатель просит отсрочку",
    askingMore: "Подробнее",
    reasonTextRequired: "Подробнее — обязательно для «Другое»",
    before: "Было",
    after: "Станет",
    loading: "Считаем новый график…",
    changed: "Договор изменился, пока вы смотрели: проверьте ещё раз",
    noRight: "Вашей роли эта операция недоступна",
    notActive: "Операции — только у действующего договора",
    done: "Готово",
    toContract: "К договору",
    printSheet: "Распечатать лист",
    noticeSent: "Клиенту отправлено SMS",
    noticeNotSent: "SMS не отправлено: у клиента нет телефона",
  },
  /** Итог крупно (08 §4.8): одна фраза — что стало с долгом. */
  verdict: {
    same: (remaining: string) => `Сумма долга не изменилась: ${remaining}`,
    decrease: (amount: string) => `Долг уменьшится на ${amount}`,
    decreased: (amount: string) => `Долг уменьшился на ${amount}`,
    closes: "Договор закроется",
    payoffSame: "Сумма долга не изменилась — договор закроется",
  },
  summary: {
    /** «4 платежа по 7 000 ₽ до 5 мая» */
    line: (count: number, regular: string, lastDue: string) =>
      `${count} ${plural(count, "платёж", "платежа", "платежей")} по ${regular} до ${lastDue}`,
    lastDiffers: (last: string) => `последний ${last}`,
    none: "Платежей не осталось",
    paidPart: (paid: string) => `оплачено ${paid}`,
    waivedPart: (waived: string) => `прощено ${waived}`,
    fresh: "новый",
  },
  earlyPayoff: {
    remaining: "Остаток",
    discount: "Скидка магазина",
    discountHint: "По желанию магазина, в договоре не обещается",
    discountOwnerOnly: "Скидку даёт владелец магазина",
    toPay: "К оплате",
    method: "Как платит",
    submit: (amount: string) => `Принять ${amount} и закрыть договор`,
    partHint:
      "Часть остатка — это обычный платёж: «Принять платёж» в карточке договора. Сумма может быть больше очередного платежа.",
    partOpen: "Принять часть суммы",
  },
  restructure: {
    from: "С какого платежа перенести",
    fromOption: (date: string, amount: string) => `${date} — ${amount}`,
    payments: "Сколько платежей",
    fewer: "Меньше платежей",
    more: "Больше платежей",
    firstDue: "Первая новая дата",
    firstDueHint: (max: string) => `Число 1–28, не позже ${max}`,
    lastDueOver: (max: string) => `Последний платёж — не позже ${max}`,
    partialNote:
      "Частично оплаченный платёж закрыт на оплаченную сумму, неоплаченное перенесено в новые платежи",
    guarantorNote:
      "Поручитель отвечает на прежних условиях, пока не подпишет новый график — распечатайте лист",
    /** Кнопка говорит, что будет (цикл 11, А-12): «Разбить остаток на 3 платежа». */
    submit: (n: number) => `Разбить остаток на ${n} ${plural(n, "платёж", "платежа", "платежей")}`,
  },
  forgive: {
    amount: "Сколько простить",
    all: "Весь остаток",
    fromEnd: "Списывается с последних платежей — ближайшие не меняются",
    guarantorNote: "Поручитель освобождается от прощённой суммы",
    submit: (amount: string) => `Простить ${amount}`,
  },
  returns: {
    full: "Весь товар",
    fullHint: "Договор расторгается: остаток аннулируется, уплаченное возвращается клиенту",
    partial: "Уменьшить цену",
    partialHint: "Брак или часть товара: цена уменьшается за счёт последних платежей",
    amount: "На сколько уменьшить цену",
    refund: "Вернуть клиенту",
    refundParts: (down: string, paid: string) => `первый взнос ${down} и платежи ${paid}`,
    annulled: (amount: string) => `Аннулируется: ${amount}`,
    noHold: "Удерживать за время пользования нельзя",
    submitFull: "Оформить возврат",
    submitPartial: (amount: string) => `Уменьшить цену на ${amount}`,
  },
  /** Строка истории: кабинет и приложение покупателя (то же в SMS). */
  history: {
    early_payoff: (discount: string | null) =>
      discount ? `Оплачен досрочно. Магазин уменьшил долг на ${discount}` : "Оплачен досрочно",
    restructure: "Магазин перенёс платежи. Сумма долга не изменилась",
    forgive: (amount: string) => `Магазин уменьшил долг на ${amount}`,
    return_partial: (amount: string) => `Магазин уменьшил цену на ${amount}`,
    return_full: (refund: string) => `Товар возвращён. Магазин вернёт ${refund}`,
    cancelled: "Договор отменён",
    title: "История",
  },
  /** SMS покупателю (как чек, 04 §6.3). */
  sms: {
    early_payoff: (shop: string, number: string, pay: string, discount: string | null) =>
      `${shop}: договор ${number} оплачен досрочно, принято ${pay}${discount ? `, скидка магазина ${discount}` : ""}. Долга нет.`,
    restructure: (shop: string, number: string, remaining: string, next: string, amount: string) =>
      `${shop} перенёс платежи по договору ${number}. Сумма долга не изменилась: ${remaining}. Ближайший платёж ${next} — ${amount}.`,
    forgive: (shop: string, number: string, amount: string, remaining: string) =>
      `${shop} уменьшил ваш долг по договору ${number} на ${amount}. Осталось ${remaining}.`,
    return_partial: (shop: string, number: string, amount: string, remaining: string) =>
      `${shop} уменьшил цену по договору ${number} на ${amount}. Осталось ${remaining}.`,
    return_full: (shop: string, number: string, refund: string) =>
      `${shop}: товар по договору ${number} возвращён, долга нет. Магазин вернёт вам ${refund}.`,
  },
  /** Лист для печати: тот же шаблон, что PDF договора. */
  pdf: {
    scheduleTitle: (number: string) => `Изменение графика платежей по договору ${number}`,
    returnTitle: (number: string) => `Акт возврата товара по договору ${number}`,
    what: "Что изменилось",
    reason: (text: string) => `Причина: ${text}`,
    before: (line: string) => `Было: ${line}`,
    after: (line: string) => `Стало: ${line}`,
    newSchedule: "Новый график платежей",
    head: ["№", "Дата", "Сумма", "Оплачено", "Списано"] as const,
    total: "Итого по графику",
    left: "Осталось оплатить",
    priceSame:
      "Цена договора не изменилась. Долг не увеличен: перенесены только даты и размер платежей.",
    /** Прощение и уменьшение цены: сумма списана, остальные платежи — как были (ревью цикла 7). */
    forgiven: (amount: string) =>
      `Магазин простил ${amount}: сумма списана с последних платежей, остальные платежи не изменились.`,
    priceReduced: (amount: string) =>
      `Цена уменьшена на ${amount}: сумма списана с последних платежей, остальные платежи не изменились.`,
    refund: (amount: string) => `Вернуть покупателю: ${amount}. Удержаний нет.`,
    annulled: (amount: string) => `Остаток долга ${amount} аннулирован.`,
    guarantor:
      "Поручитель подписью ниже соглашается отвечать по новому графику. Без подписи он отвечает на прежних условиях.",
  },
  errors: {
    changed: "Договор изменился, пока вы смотрели: проверьте ещё раз",
    rows: "Новый график не сходится с договором — обновите страницу",
    limits: "Даты или число платежей вне правил отсрочки",
    reason: "Укажите причину",
    notActive: "Операции — только у действующего договора",
    /** Покупатель сообщил об оплате, магазин ещё не проверил (ревью цикла 7). */
    pendingClaim: (amount: string | null) =>
      `Покупатель сообщил об оплате${amount ? ` ${amount}` : ""} — сначала подтвердите или отклоните её в «Сегодня»`,
    key: "Ключ повтора уже использован другой операцией",
    debt: "Долг не может вырасти — операция отклонена",
    fromSeq: "Этот платёж уже оплачен — выберите неоплаченный",
    firstDue: (max: string) => `Первая новая дата — с завтра до ${max}, число 1–28`,
    lastDue: (max: string) => `Последний платёж — не позже ${max}: уменьшите число платежей`,
  },
} as const;
