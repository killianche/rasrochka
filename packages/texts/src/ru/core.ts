// Тексты ядра расчёта (packages/core): проверка условий рассрочки, ошибки
// расчёта, причины рейтинга, подпись суммы для экранного диктора. Суммы
// приходят уже отформатированными (formatRub ядра): каталог не зависит от ядра.
import { plural } from "../format";

export const core = {
  money: {
    rubles: (n: bigint) => plural(n, "рубль", "рубля", "рублей"),
    kopecks: (n: bigint) => plural(n, "копейка", "копейки", "копеек"),
    minus: "минус",
    /** Короткая сумма над столбиком (цикл 11): «127 тыс ₽», «1,2 млн ₽». */
    thousands: "тыс",
    millions: "млн",
    divisorPositive: "Делитель должен быть больше нуля",
    bpInteger: (bp: unknown) => `Базисные пункты — целое число, получено ${bp}`,
  },
  allocate: {
    amountPositive: "Сумма платежа должна быть больше нуля",
    fullyPaid: "График полностью оплачен — разносить нечего",
    exceeds: (amount: string, left: string) =>
      `Платёж ${amount} больше остатка ${left}: используйте досрочное погашение`,
  },
  /** Операции над договором после подписи (D-083). */
  operations: {
    discountRange: (left: string) =>
      `Скидка — от 0 и меньше остатка ${left}: простить весь остаток — «Простить часть»`,
    amountPositive: "Сумма должна быть больше нуля",
    amountOver: (amount: string, left: string) => `Сумма ${amount} больше остатка ${left}`,
  },
  dueDate: {
    format: (text: string) => `Дата платежа должна быть в виде ГГГГ-ММ-ДД: ${text}`,
    day: "День платежа — с 1 по 28, чтобы дата не прыгала по концу месяца",
  },
  /** Свой график и «раз в 2 недели» (D-139). */
  schedule: {
    rowsCount: (min: number, max: number) => `В графике от ${min} до ${max} платежей`,
    datesOrder: (seq: number) => `Платёж ${seq}: дата должна быть позже предыдущей`,
    firstDue: (max: number) => `Первый платёж — с завтрашнего дня и не дальше ${max} дней`,
    tooShort: (date: string) => `Последний платёж — не раньше ${date}: рассрочка дольше 60 дней`,
    tooLong: (date: string) => `Последний платёж — не позже ${date}: срок условий плюс месяц`,
    amountMin: (seq: number, min: string) => `Платёж ${seq}: сумма от ${min}`,
    weights: "Веса месяцев — целые числа больше нуля",
    overRemaining: (over: string) => `Платежи уже больше суммы к оплате на ${over}`,
  },
  dum: {
    termOver: "Срок больше 24 месяцев — вне рекомендаций ДУМ ЧР",
    markupOver: (share: string, cap: string) =>
      `Наценка ${share} от цены — ДУМ ЧР рекомендует до ${cap} на этот срок`,
    markupThird: "Наценка больше трети цены товара",
  },
  calc: {
    pricePositive: "Цена должна быть больше нуля",
    financedPositive: "Сумма в рассрочку должна быть больше нуля",
    minMarkupNegative: "Минимальная наценка не может быть отрицательной",
    markupRoundPositive: "Кратность наценки должна быть больше нуля",
    noMarkupForTerm: (months: number) => `В тарифе нет наценки для срока ${months} мес.`,
    priceOutsideTariff: (price: string) => `Цена ${price} вне границ варианта рассрочки`,
    unknownMarkupMode: (mode: string) => `Неизвестный режим наценки: ${mode}`,
    downNegative: "Первый взнос не может быть отрицательным",
    downBounds: "Границы первого взноса — от 0 до 10 000 bp, минимум не больше максимума",
    minPayments: (n: number) => `Рассрочка — не меньше ${n} ежемесячных платежей`,
    downRange: (min: string, max: string) => `Первый взнос должен быть от ${min} до ${max}`,
    nothingToReschedule: "Нет неоплаченных платежей для переноса",
    restructureNoIncrease: "Реструктуризация не может увеличить долг",
    restructureNoEarlier:
      "Новый график только отодвигает платежи: к любой дате клиент должен не больше, чем по прежнему графику",
    paymentsInteger: (n: unknown) => `Число платежей — целое от 1, получено ${n}`,
    lastPayment: "Последний платёж должен быть больше нуля и не больше обычного",
    scheduleSum: (sum: string, remaining: string) =>
      `Сумма графика ${sum} не равна остатку ${remaining}`,
    paymentRoundPositive: "Кратность платежа должна быть больше нуля",
    splitFailed: "Не удалось разделить остаток на платежи",
    desiredPositive: "Желаемый платёж должен быть больше нуля",
  },
  /** Проверка условий рассрочки (validateTariff, quoteTariff). */
  tariff: {
    priceOutside: (price: string, min: string, max: string) =>
      `Цена ${price} вне варианта: от ${min} до ${max}`,
    termMissing: (months: number) => `Срока ${months} мес. нет в этом варианте`,
    termsEmpty: "Добавьте хотя бы один срок",
    termInteger: "Срок — целое число месяцев",
    termMin: (n: number) => `Срок — не меньше ${n} месяцев`,
    termMax: (n: number) => `Срок — не больше ${n} месяцев`,
    termRepeat: "Каждый срок — один раз",
    markupMissing: (terms: string) => `Укажите наценку для срока: ${terms} мес.`,
    markupTooBig: "Наценка получается слишком большой — проверьте, нет ли лишней цифры",
    bandsEmpty: "Добавьте хотя бы один диапазон цены",
    bandRange: "В диапазоне цена «от» больше нуля и не больше «до»",
    bandsOverlap: "Диапазоны цены не должны пересекаться",
    bandsGap:
      "Диапазоны должны идти подряд, без пропусков, от наименьшей до наибольшей цены товара",
    bandMarkup: "Наценка в диапазоне — в целых рублях, не меньше нуля",
    markupExtra: (terms: string) =>
      `Уберите наценку для сроков, которых нет в списке: ${terms} мес.`,
    priceMinPositive: "Цена «от» — больше нуля",
    priceMaxOrder: "Цена «до» — не меньше цены «от»",
    downOrder: "Первый взнос: «от» не больше «до», обе границы — от 0 до всей цены",
    downMax: "Первый взнос — не больше 99 % цены, иначе платить частями нечего",
    minMarkup: "Минимальная наценка — в целых рублях, не меньше нуля",
    paymentRound: "Платёж округляем до 1, 10, 50 или 100 ₽",
  },
  /** Причины рейтинга клиента (05 §2). */
  rating: {
    /** «из 21 платежа», «из 22 платежей». */
    payments: (n: number) => plural(n, "платежа", "платежей", "платежей"),
    overdueNow: (days: number) => `Сейчас просрочка ${days} дн.`,
    malicious: "Магазин отметил злостную просрочку",
    badDebts: (n: number) => `Не вернул долг: ${n}`,
    noHistory: "Пока нет истории на платформе",
    onTime: (onTime: number, total: number, word: string) =>
      `Вовремя ${onTime} из ${total} ${word}`,
    lateYear: "Опоздание больше 30 дней за последний год",
    closed: (n: number) => `Закрыто рассрочек: ${n}`,
    reviews: (stars: string, count: number) => `Оценка магазинов ${stars} из 5 (${count})`,
  },
} as const;
