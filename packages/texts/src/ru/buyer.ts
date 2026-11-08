// Тексты приложения покупателя (E1.6, apps/client). Простой русский для
// человека без опыта банковских приложений: без «кредит», «заём», «процент»,
// «ставка», «переплата», «пеня» (ловит pnpm check). Понятия кабинета берутся
// из общих ключей: способы оплаты — t.payments.method, статус договора —
// t.contracts.status, причины отмены — t.payments.reverse.reasons, график и
// состояния экранов — t.native. Своё здесь — только то, что покупатель
// видит иначе, чем продавец: «Сторно» у прилавка — «Отменён» у покупателя.
import { CLIENT, PAYMENTS } from "@rasrochka/rules";
import { count } from "../format";
import { common } from "./common";
import { domain } from "./domain";
import { native } from "./native";
import { payments } from "./payments";
import { status } from "./status";

export const buyer = {
  appName: "Рассрочка",
  tabs: { installments: "Рассрочки", payments: "Платежи", profile: "Профиль" },

  login: {
    title: "Рассрочка",
    lead: "Войдите по номеру телефона, на который магазин оформил рассрочку. Пришлём код в SMS.",
    phone: "Номер телефона",
  },

  /** D-079: первый вход на этом телефоне. */
  identity: {
    /** «Найдены рассрочки на имя М*** А***» */
    found: (masked: string) => `Найдены рассрочки на имя ${masked}`,
    passportLead: `Чтобы никто другой не увидел ваши рассрочки, введите последние ${CLIENT.identity.passportDigits} цифры паспорта.`,
    passportLabel: `Последние ${CLIENT.identity.passportDigits} цифры паспорта`,
    birthLead: "Чтобы никто другой не увидел ваши рассрочки, введите дату рождения.",
    birthLabel: "Дата рождения (ДД.ММ.ГГГГ)",
    birthInvalid: "Введите дату полностью: ДД.ММ.ГГГГ",
    submit: "Показать рассрочки",
    checking: "Проверяем",
    /** «Цифры не совпали. Осталось попыток: 4» */
    wrong: (left: number) => `Не совпало. Осталось попыток: ${left}`,
    storeTitle: "Подтвердить может только магазин",
    storeText:
      "В карточке у магазина нет ни паспорта, ни даты рождения. Позвоните в магазин, где оформляли рассрочку.",
    notMe: "Это не я",
    notMeTitle: "Рассрочки на этот номер оформлены на другого человека",
    notMeText:
      "Если номер теперь ваш, обратитесь в магазин, где оформляли свою рассрочку: её покажем здесь, когда магазин впишет ваш номер.",
    back: common.back,
  },

  home: {
    title: "Рассрочки",
    remaining: "Осталось",
    next: "Ближайший платёж",
    /** «5 декабря · 7 100 ₽» */
    nextAt: (date: string, amount: string) => `${date} · ${amount}`,
    nextLabel: (date: string, amount: string, store: string) =>
      `Ближайший платёж ${date}, ${amount}, ${store}. Как оплатить`,
    /** Срок прошёл, льготные дни идут (К-1): «Срок был 4 ноября · 20 200 ₽». */
    lateAt: (date: string, amount: string) => `Срок был ${date} · ${amount}`,
    lateLabel: (date: string, amount: string, store: string) =>
      `Платёж ${amount} в ${store}, срок был ${date}. Как оплатить`,
    /** Просрочка есть (Х-8): в карточке — она, а не следующий срок. */
    dueNow: "К оплате сейчас",
    /** Просрочка в нескольких магазинах: «В 2 магазинах» — у каждого своя плашка ниже. */
    dueNowStores: (n: number) =>
      `В ${n} ${n % 10 === 1 && n % 100 !== 11 ? "магазине" : "магазинах"}`,
    dueNowLabel: (amount: string, store: string) =>
      `К оплате сейчас ${amount}, ${store}. Как оплатить`,
    /** «На проверке у магазина: 7 100 ₽» */
    pending: (amount: string) => `На проверке у магазина: ${amount}`,
    allPaid: "Все рассрочки оплачены",
    /** Под суммой к оплате (цикл 12): «Осталось всего 50 414 ₽». */
    remainingAll: (amount: string) => `Осталось всего ${amount}`,
    mine: "Мои рассрочки",
    /** «Закрытые · 2» */
    closed: (n: number) => `Закрытые · ${n}`,
    /** «2 из 6 платежей» */
    progress: (paid: number, total: number) =>
      `${paid} из ${count(total, "платежа", "платежей", "платежей")}`,
    emptyTitle: "Здесь появятся рассрочки, оформленные в магазинах на ваш номер",
    emptyText: "Когда магазин оформит рассрочку на ваш номер, она появится здесь сама.",
    howItWorks: "Как это работает",
    howItWorksText:
      "Магазин оформляет рассрочку на ваш номер телефона. Здесь видно, сколько осталось, когда следующий платёж и как его оплатить. Оплатили переводом — нажмите «Я оплатил», магазин проверит и подтвердит.",
  },

  /** Просрочка — спокойно: факт и что делать, без угроз (разбор цикла 5, угол 2). */
  overdue: {
    /** «Просрочка 7 100 ₽ · 3 дня» */
    title: (amount: string, days: string) => `${native.status.overdue} ${amount} · ${days}`,
    calm: "Сумма долга не изменится",
    text: "Оплатите, как сможете, или позвоните в магазин.",
    /** Плашка — на каждый магазин (разбор цикла 8, Х-4): чей долг и куда платить. */
    inStore: (store: string) => `«${store}». Оплатите, как сможете, или позвоните в магазин.`,
    days: (n: number) => count(n, "день", "дня", "дней"),
    /** Пилюля рядом с суммой к оплате (цикл 12): «Просрочка · 40 дней». */
    pill: (days: string) => `${native.status.overdue} · ${days}`,
    /** Одной строкой под суммой: факт без угроз. */
    calmLine: "Сумма долга не изменится. Оплатите, как сможете, или позвоните в магазин.",
  },

  contract: {
    /** Что внутри «Подробнее» договора (цикл 12). */
    detailsHint: "товары, цены, документы",
    /** «Осталось 35 368 ₽ из 42 468 ₽» */
    remainingOf: (left: string, total: string) => `Осталось ${left} из ${total}`,
    /** Списал магазин (скидка, прощение, возврат) — отдельно от оплаченного (разбор цикла 9). */
    waived: (amount: string) => `Магазин списал ${amount} — эту сумму платить не нужно`,
    store: "Магазин",
    call: "Позвонить",
    callLabel: (store: string) => `Позвонить в магазин ${store}`,
    items: "Товары",
    /** «Samsung Galaxy A55 · 1 шт.» */
    itemQty: (qty: number) => `${qty} шт.`,
    payments: "Платежи",
    paymentsEmpty: "Платежей пока нет",
    documents: "Документы",
    pdf: "Договор и график (PDF)",
    pdfOpening: "Открываем",
    terms: "Условия",
    cashPrice: "Цена товара",
    downPayment: "Первый взнос",
    markup: domain.installment.markupTotal,
    totalPrice: domain.installment.totalPrice,
    /** «6 месяцев» */
    term: (n: number) => count(n, "месяц", "месяца", "месяцев"),
    termLabel: "Срок",
    notFound: "Такой рассрочки у вас нет",
  },

  /** Как покупатель видит платёж (у продавца — t.payments.status). */
  paymentStatus: status.buyerPayment,
  /** «Отменён магазином: Ошибка в сумме» */
  reversedBecause: (reason: string) => `Отменён магазином: ${reason}`,
  /** «Магазин: перевода с вашей карты не нашли» */
  rejectedBecause: (reason: string) => `Магазин: ${reason}`,
  downPayment: payments.kind.down_payment,
  /** «Наличные · 5 ноября» */
  paymentMeta: (method: string, date: string) => `${method} · ${date}`,
  screenshotSent: "скриншот отправлен",

  pay: {
    title: "Как оплатить",
    /** «К оплате 7 100 ₽ до 5 декабря» */
    due: (amount: string, date: string) => `К оплате ${amount} до ${date}`,
    overdueDue: (amount: string) => `Просрочено ${amount}`,
    sbp: "По номеру телефона (СБП)",
    card: "На карту",
    cash: "Наличными в магазине",
    comment: "Комментарий к переводу",
    /** «А-000001, Аушев» */
    commentValue: (number: string, lastName: string) => `${number}, ${lastName}`,
    copy: "Скопировать",
    copied: "Скопировано",
    copyLabel: (what: string) => `Скопировать: ${what}`,
    claim: "Я оплатил",
    claimHint:
      "Перевели — нажмите «Я оплатил» и приложите скриншот: магазин быстрее найдёт платёж.",
    noDetails:
      "Магазин ещё не указал, куда переводить. Позвоните в магазин или оплатите наличными.",
    nothingDue: "Сейчас платить ничего не нужно",
  },

  /** Подтверждение договора в приложении (E1.6г, 08 §1.2, D-081). */
  confirm: {
    awaitingTitle: "Ждёт вашего подтверждения",
    awaitingText: (store: string) =>
      `«${store}» оформил на вас рассрочку. Проверьте условия и подтвердите — или скажите, что это не вы.`,
    open: "Посмотреть и подтвердить",
    title: "Подтверждение договора",
    lead: "Проверьте, что всё как договаривались. Подтверждение — как подпись: после него ни цена, ни платежи не меняются.",
    what: "Что и где",
    howMuch: "Сколько",
    schedule: "График платежей",
    guarantors: "Поручители",
    noGuarantors: "Без поручителя",
    clauses: "Дополнительные пункты",
    noClauses: "Дополнительных пунктов нет",
    pdf: "Договор целиком (PDF)",
    submit: "Подтверждаю",
    submitting: "Подтверждаем",
    notMe: "Это не я",
    confirmedTitle: "Договор подтверждён",
    confirmedText: "Магазин примет первый взнос — и рассрочка начнётся. Платежи — в «Рассрочках».",
    done: "Готово",
    disputeTitle: "Что не так?",
    disputeLead: "Договор не подтвердится. Магазин увидит ваш ответ и свяжется с вами.",
    reasons: {
      not_me: "Я не оформлял эту рассрочку",
      wrong_terms: "Условия не те, о которых договаривались",
      other: "Другое",
    } satisfies Record<(typeof CLIENT.disputeReasons)[number], string>,
    comment: "Что случилось",
    commentRequired: "Опишите, что не так",
    send: "Отправить магазину",
    sending: "Отправляем",
    disputedTitle: "Вы сообщили: это не я",
    disputedText: "Договор не подтверждён. Магазин увидит ваш ответ и свяжется с вами.",
    unknownOutcome:
      "Не знаем, дошло ли до магазина: связь оборвалась. Нажмите ещё раз — второго подтверждения не будет.",
  },
  claim: {
    title: "Сообщить об оплате",
    /** Нет ответа (В-10): повтор с тем же ключом — второго сообщения не будет. */
    unknownOutcome:
      "Не знаем, дошло ли сообщение до магазина: связь оборвалась. Нажмите «Повторить» — второго сообщения не будет.",
    amount: "Сумма, ₽",
    amountRequired: "Введите сумму",
    /** «Больше остатка: осталось 35 368 ₽» */
    amountTooBig: (left: string) => `Больше остатка: осталось ${left}`,
    method: "Как платили",
    methods: {
      card_transfer: payments.method.card_transfer,
      bank_transfer: payments.method.bank_transfer,
    },
    screenshot: "Скриншот перевода",
    attach: "Приложить скриншот",
    replace: "Заменить",
    remove: "Убрать",
    optional: "необязательно",
    fileHint: `Картинка JPEG, PNG или WebP до ${Math.round(PAYMENTS.claimFileMaxBytes / 1024 / 1024)} МБ`,
    comment: "Комментарий",
    submit: "Отправить магазину",
    sending: "Отправляем",
    doneTitle: "Отправлено",
    doneText: "Магазин проверит и подтвердит. Статус — в «Платежах».",
    done: "Готово",
  },

  feed: {
    title: "Платежи",
    overdue: "Просрочено",
    today: "Сегодня",
    soon: "Ближайшие",
    history: "История",
    emptyTitle: "Платежей нет",
    emptyText: "Здесь будут платежи по всем вашим рассрочкам.",
    /** «Электроника Назрань · А-000001» */
    where: (store: string, number: string) => `${store} · ${number}`,
  },

  profile: {
    title: "Профиль",
    phone: "Номер телефона",
    theme: "Тема",
    themes: { system: "Как в системе", light: "Светлая", dark: "Тёмная" },
    support: "Поддержка",
    supportText:
      "Вопрос по рассрочке — в магазин, где оформляли. Не получается войти или что-то не работает — напишите нам.",
    logout: "Выйти",
    loggingOut: "Выходим",
    /** Ссылки на сайт (1.21): правила и политика, вопросы и ответы. */
    rules: "Правила и обработка данных",
    supportSite: "Вопросы и ответы",
  },

  /** Только демо: вход по ссылке /demo/<кто>. */
  demo: {
    signingIn: "Входим в демо…",
    failed: "Не получилось войти по ссылке",
    byPhone: "Войти по номеру",
  },
} as const;
