// Тексты: «Калькулятор» у прилавка и экран «Показать клиенту».
import { common } from "./common";
import { domain } from "./domain";

/** «7 250 ₽ в месяц» */
const perMonth = (amount: string) => `${amount} в месяц`;

export const calculator = {
  perMonth,
  /** Владельцу — в «Варианты рассрочки»: сроки, наценка, взнос. */
  settings: "Настроить",
  noTariffs: {
    title: "Вариантов рассрочки пока нет",
    text: "Калькулятор считает по вариантам рассрочки магазина: срокам, наценке и первому взносу.",
  },
  price: {
    label: "Цена товара, ₽",
    invalid: "Цена — целыми рублями, например 45 990",
    productNotFound: "Товар не нашли — введите цену или найдите его ниже",
    productLoading: "Загружаем товар…",
    /** «В каталоге этот товар стоит 45 990 ₽» */
    catalogPrice: (price: string) => `В каталоге этот товар стоит ${price}`,
    hint: "Цена при оплате сразу — или найдите товар ниже",
  },
  down: {
    label: "Первый взнос, ₽",
    /** Ползунок взноса — для диктора. */
    slider: "Первый взнос",
    invalid: "Взнос — целыми рублями, например 10 000",
    /** «Первый взнос — от 9 198 ₽ до 36 792 ₽» */
    outOfRange: (min: string, max: string) => `Первый взнос — от ${min} до ${max}`,
    /** «Наименьший — 9 198 ₽» */
    smallest: (min: string) => `Наименьший — ${min}`,
    /** «Пусто — наименьший взнос. Можно от … до …» */
    hint: (min: string, max: string) => `Пусто — наименьший взнос. Можно от ${min} до ${max}`,
  },
  showClient: "Показать покупателю",
  /** В мастер договора с тем же товаром и условиями (E1.4). */
  issue: "Оформить договор",
  /** «5 платежей по 7 250 ₽» — общая фраза (domain.installment.paymentsPhrase). */
  paymentsEqual: (n: number, _word: string, regular: string) =>
    domain.installment.paymentsPhrase(n, regular, regular),
  /** «5 платежей — 4 по 7 250 ₽ и последний 7 165 ₽» */
  paymentsLast: (n: number, _word: string, regular: string, last: string) =>
    domain.installment.paymentsPhrase(n, regular, last),
  result: {
    enterPrice: "Введите цену — здесь сразу появится платёж в месяц.",
    payNow: "Этот товар продаётся только с оплатой сразу.",
    /** «Для цены 45 990 ₽ нет вариантов рассрочки.» */
    noTerms: (price: string) => `Для цены ${price} нет вариантов рассрочки.`,
    changeTariffs: "Изменить варианты",
    checkDown: "Проверьте первый взнос.",
    total: "Цена в рассрочку",
    /** «Нужен поручитель», «Нужен поручитель: 2» */
    guarantor: (n: number) => `Нужен поручитель${n > 1 ? `: ${n}` : ""}`,
  },
  /** Для диктора: «7 250 ₽ в месяц, 6 месяцев» */
  live: (monthly: string, term: number, months: string) =>
    `${perMonth(monthly)}, ${term} ${months}`,
  picker: {
    remove: "Убрать товар",
    search: common.productSearch.label,
    placeholder: common.productSearch.placeholder,
    notFound: "Не нашли. Введите цену вручную — посчитаем так же.",
    found: common.productSearch.found,
  },
  suggest: {
    title: "Подобрать под платёж",
    lead: "Покупатель говорит, сколько может платить в месяц, — покажем сроки и первый взнос.",
    label: "Может платить в месяц, ₽",
    submit: "Подобрать",
    /** «Даже с наибольшим взносом платёж больше 3 000 ₽. …» */
    none: (amount: string) =>
      `Даже с наибольшим взносом платёж больше ${amount}. Попробуйте другой вариант или сумму побольше.`,
    options: "Подходящие варианты",
    /** «6 месяцев · взнос 9 198 ₽» */
    option: (term: number, months: string, down: string) => `${term} ${months} · взнос ${down}`,
    /** «наценка 2 010 ₽» */
    markup: (markup: string) => `наценка ${markup}`,
  },
  client: {
    dialog: "Расчёт для покупателя",
    /** «вариант «Основной»» */
    tariff: (name: string) => `вариант «${name}»`,
    /** «Платёж в месяц · 6 месяцев» */
    monthly: (term: number, months: string) => `Платёж в месяц · ${term} ${months}`,
    /** «Сегодня — первый взнос 9 198 ₽» */
    downToday: (down: string) => `Сегодня — первый взнос ${down}`,
    noDown: "Без первого взноса",
    oneGuarantor: "Нужен поручитель.",
    guarantors: (n: number) => `Нужно поручителей: ${n}.`,
    fixedPrice: "Цена фиксируется в договоре и после подписи не растёт.",
  },
} as const;
