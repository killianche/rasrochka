// Тексты приложения покупателя (E1.6, apps/client). Простой русский для
// человека без опыта банковских приложений: без «кредит», «заём», «процент»,
// «ставка», «переплата», «пеня» (ловит pnpm check). Понятия кабинета берутся
// из общих ключей: способы оплаты — t.payments.method, статус договора —
// t.contracts.status, причины отмены — t.payments.reverse.reasons, график и
// состояния экранов — t.native. Своё здесь — только то, что покупатель
// видит иначе, чем продавец: «Сторно» у прилавка — «Отменён» у покупателя.
import { CLIENT, type MarketplaceSection, type MarketplaceSort } from "@rasrochka/rules";
import { count, plural } from "../format";
import { common } from "./common";
import { domain } from "./domain";
import { native } from "./native";
import { payments } from "./payments";
import { states } from "./states";
import { status } from "./status";

export const buyer = {
  appName: "Рассрочка",
  tabs: { installments: "Рассрочки", catalog: "Товары", payments: "Платежи", profile: "Профиль" },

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
    /** Срок прошёл, льготные дни идут (К-1): «Срок был 4 ноября · 20 200 ₽». */
    lateAt: (date: string, amount: string) => `Срок был ${date} · ${amount}`,
    /** Просрочка есть (Х-8): в карточке — она, а не следующий срок. */
    dueNow: "К оплате сейчас",
    /** Просрочка в нескольких магазинах: «В 2 магазинах» — у каждого своя плашка ниже. */
    dueNowStores: (n: number) =>
      `В ${n} ${n % 10 === 1 && n % 100 !== 11 ? "магазине" : "магазинах"}`,
    allPaid: "Все рассрочки оплачены",
    /** Нажатие на ближайший платёж — договор с графиком (оплат в приложении нет, D-097). */
    openContract: "Открыть договор",
    /** Герой при просрочке (редизайн 10.11.2026): одна спокойная строка с замком. */
    notGrow: "Сумма не вырастет",
    /** Под суммой к оплате (цикл 12): «Осталось всего 50 414 ₽». */
    remainingAll: (amount: string) => `Осталось всего ${amount}`,
    /** Подвал героя (11.11.2026): остаток по всем рассрочкам. */
    remainingAllLabel: "Осталось по всем рассрочкам",
    /** «2 рассрочки» — сколько действует. */
    activeCount: (n: number) => count(n, "рассрочка", "рассрочки", "рассрочек"),
    /** Ближайший платёж в другом магазине, чем подпись: «5 декабря · Электроника Назрань». */
    nextWhere: (date: string, store: string) => `${date} · ${store}`,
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
      "Магазин оформляет рассрочку на ваш номер телефона. Здесь видно, сколько осталось и когда следующий платёж. Платите как привыкли — наличными в магазине или переводом на карту. Платёж отмечает магазин, а приложение напомнит о сроке.",
  },

  /**
   * Срок платежа (11.11.2026): одна подпись на карточке рассрочки, герое и в
   * календаре «Платежей». Состояние — dueState из packages/rules.
   */
  due: {
    /** «Просрочка · 3 дня» — сколько дней, по базе (после льготных дней). */
    overdue: (days: number) =>
      days > 0
        ? `${native.status.overdue} · ${count(days, "день", "дня", "дней")}`
        : native.status.overdue,
    /** Срок прошёл, льготные дни идут (К-1): не просрочка. */
    late: (days: number) =>
      days === 1 ? "Срок был вчера" : `Срок был ${count(days, "день", "дня", "дней")} назад`,
    today: "Сегодня",
    tomorrow: "Завтра",
    /** «Через 5 дней» */
    inDays: (days: number) => `Через ${count(days, "день", "дня", "дней")}`,
    paid: native.status.paid,
  },

  /** Карточка рассрочки (11.11.2026): одна на «Рассрочки» и шапку договора. */
  card: {
    next: "Ближайший платёж",
    /** «Оплачено 2 из 6 платежей» */
    paidCount: (paid: number, total: number) =>
      `Оплачено ${paid} из ${count(total, "платежа", "платежей", "платежей")}`,
    /** «Осталось 4 платежа» */
    leftCount: (n: number) => `Осталось ${count(n, "платёж", "платежа", "платежей")}`,
    /** Справа от полосы: «осталось 35 368 ₽». */
    leftMoney: (amount: string) => `осталось ${amount}`,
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
    /** Договор ждёт не покупателя (подтвердил или подписывает в магазине) — пилюля статуса. */
    awaitingStore: "Оформляется в магазине",
    /** Списал магазин (скидка, прощение, возврат) — отдельно от оплаченного (разбор цикла 9). */
    waived: (amount: string) => `Магазин списал ${amount} — эту сумму платить не нужно`,
    store: "Магазин",
    call: "Позвонить",
    callLabel: (store: string) => `Позвонить в магазин ${store}`,
    whatsapp: "WhatsApp",
    whatsappLabel: (store: string) => `WhatsApp магазина ${store}`,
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

  /**
   * Витрина площадки (фаза 3, docs/07; 11.11.2026): товары всех магазинов.
   * Заявок, переписки и избранного пока нет — и кнопок для них тоже.
   */
  catalog: {
    title: "Товары",
    /** Подсказка поиска — что искать, а не «Поиск» (SearchField). */
    search: "Телефон, диван, холодильник",
    all: "Все",
    sections: {
      phones: "Телефоны",
      electronics: "ТВ и ноутбуки",
      appliances: "Для дома",
      furniture: "Мебель",
    } satisfies Record<MarketplaceSection, string>,
    /** «от 7 100 ₽/мес» — на карточке и в товаре. */
    fromMonthly: (amount: string) => `от ${amount}/мес`,
    /** Для диктора: «от 7 100 рублей в месяц». */
    fromMonthlyLabel: (amount: string) => `от ${amount} в месяц`,
    emptyTitle: "Товаров пока нет",
    emptyText: "Магазины скоро добавят свои товары.",
    notFoundTitle: "Ничего не нашли",
    notFoundText: "Попробуйте другое слово или раздел.",
    showAll: "Показать все",
    loadingMore: "Загружаем ещё",
    loadMoreFailed: "Не получилось загрузить ещё",
    retry: common.retry,
    /** Подсказка карточки для диктора. */
    openHint: "Открыть товар",
    /** «Найдено 47 товаров» */
    found: (n: number) =>
      `${plural(n, "Найден", "Найдено", "Найдено")} ${count(n, "товар", "товара", "товаров")}`,
    goods: (n: number) => count(n, "товар", "товара", "товаров"),
    /** Лента и шторка фильтров (итерация 2, «как Ozon / Wildberries»). */
    filters: {
      title: "Фильтры",
      /** Кнопка с числом включённых фильтров — для диктора. */
      openLabel: (n: number) => (n === 0 ? "Фильтры" : `Фильтры, включено ${n}`),
      sort: "Сортировка",
      sorts: {
        new: "Сначала новые",
        price_asc: "Сначала дешевле",
        price_desc: "Сначала дороже",
      } satisfies Record<MarketplaceSort, string>,
      price: "Цена, ₽",
      from: "от",
      to: "до",
      /** «Есть от 690 до 239 990 ₽» */
      priceRange: (min: string, max: string) => `Есть от ${min} до ${max}`,
      priceOrder: "«Цена от» больше, чем «до»",
      priceInvalid: "Проверьте сумму",
      sections: "Раздел",
      stores: "Магазины",
      more: "Ещё",
      inStock: "В наличии",
      zeroDown: "Без взноса",
      zeroDownLong: "Без первого взноса",
      zeroDownHint: "Магазин разрешает начать рассрочку без первого взноса",
      reset: "Сбросить",
      /** «Показать 24 товара» */
      show: (n: number) =>
        n === 0 ? "Ничего не нашли" : `Показать ${count(n, "товар", "товара", "товаров")}`,
      counting: "Считаем…",
      notFoundTitle: "Под эти фильтры товаров нет",
      notFoundText: "Уберите часть фильтров или поищите другое слово.",
      resetAll: "Сбросить фильтры",
      /** Чип выбранного магазина в ряду — «Магазин: Электроника» */
      storeChip: (name: string) => name,
      /** Чип цены: «до 50 000 ₽», «от 10 000 ₽», «10 000 – 50 000 ₽» */
      priceChip: (from: string | null, to: string | null) =>
        from && to ? `${from} – ${to}` : from ? `от ${from}` : `до ${to ?? ""}`,
      clearChip: (label: string) => `Убрать фильтр «${label}»`,
    },
    card: {
      /** «3 100 ₽ × 12 мес» */
      perMonth: (amount: string, months: number) => `${amount} × ${months} мес`,
      perMonthLabel: (amount: string, months: number) =>
        `${amount} в месяц, ${count(months, "месяц", "месяца", "месяцев")}`,
      onOrder: "Под заказ",
      cashOnly: "Только оплата сразу",
      verified: "Магазин проверен",
    },
    store: {
      back: "Назад",
      verified: "Проверен площадкой",
      /** «На площадке с 2026 года» */
      since: (year: string) => `На площадке с ${year} года`,
      goods: "Товары магазина",
      notFoundTitle: "Магазин не найден",
      notFoundText: "Возможно, он больше не продаёт на площадке.",
    },
    product: {
      back: "Товары",
      /** «на 6 месяцев, первый взнос 9 200 ₽» */
      terms: (term: string, down: string) => `на ${term}, первый взнос ${down}`,
      /** Золото, серебро или рассрочку выключил магазин (docs/07 §3). */
      noInstallment: "На этот товар рассрочки нет",
      askStore: "Условия рассрочки подскажут в магазине",
      inStock: "В наличии",
      onOrder: "Под заказ",
      about: "О товаре",
      store: "Магазин",
      hours: "Часы работы",
      call: "Позвонить",
      callLabel: (store: string) => `Позвонить в магазин ${store}`,
      whatsapp: "WhatsApp",
      whatsappLabel: (store: string) => `WhatsApp магазина ${store}`,
      /** Галерея: «Фото 2 из 5». */
      photoOf: (n: number, total: number) => `Фото ${n} из ${total}`,
      /** Счётчик на фото: «2 / 5». */
      photoCounter: (n: number, total: number) => `${n} / ${total}`,
      showPhoto: (n: number) => `Показать фото ${n}`,
      calculator: "Рассрочка",
      /** Чип срока: «6 мес» */
      termChip: (months: number) => `${months} мес`,
      termChipLabel: (months: number) => `На ${count(months, "месяц", "месяца", "месяцев")}`,
      perMonth: "в месяц",
      down: "Первый взнос",
      noDown: "Без взноса",
      /** Переключатель калькулятора: варианты без первого взноса. */
      zeroDown: "Без первого взноса",
      total: "Всего за товар",
      /** «Последний платёж — 2 950 ₽» */
      last: (amount: string) => `Последний платёж — ${amount}`,
      calcNote: "Точные условия магазин подтвердит при оформлении",
      specs: "Характеристики",
      allSpecs: (n: number) => `Все характеристики · ${n}`,
      collapse: "Свернуть",
      readMore: "Читать полностью",
      verified: "Магазин проверен",
      allGoods: "Все товары магазина",
      openMap: "Открыть на карте",
      openMapLabel: (address: string) => `Открыть на карте: ${address}`,
      similar: "Похожие",
      cashOnly: "Только оплата сразу",
    },
  },

  /** Как покупатель видит платёж (у продавца — t.payments.status). */
  paymentStatus: status.buyerPayment,
  /** «Отменён магазином: Ошибка в сумме» */
  reversedBecause: (reason: string) => `Отменён магазином: ${reason}`,
  downPayment: payments.kind.down_payment,
  /** Знак строки взноса в графике (D-103): сиреневый кошелёк и слово. */
  downPaid: "Внесён",
  /** «Наличные · 5 ноября» */
  paymentMeta: (method: string, date: string) => `${method} · ${date}`,

  /** Подтверждение договора в приложении (E1.6г, 08 §1.2, D-081). */
  confirm: {
    awaitingTitle: "Ждёт вашего подтверждения",
    awaitingText: (store: string) =>
      `Магазин «${store}» оформил на вас рассрочку. Проверьте условия и подтвердите — или скажите, что это не вы.`,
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
      not_me: "Эту рассрочку оформил не я",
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
    /** Календарь по месяцам (11.11.2026): итог месяца справа от названия. */
    monthDue: (amount: string) => `К оплате ${amount}`,
    monthPaid: (amount: string) => `Внесено ${amount}`,
    /** Строка графика в договоре: «Платёж 2 из 6». */
    installment: (seq: number, total: number) => `Платёж ${seq} из ${total}`,
    /** Как внесён платёж — рядом со способом: «Наличные · в магазине». */
    source: {
      merchant: "в магазине",
      client_report: "по вашему сообщению",
      online: "онлайн",
      import: "из записей магазина",
    },
    /** «Наличные · в магазине» */
    how: (method: string, source: string) => `${method} · ${source}`,
  },

  profile: {
    title: "Профиль",
    /** Раздел строк с иконками (редизайн 10.11.2026). */
    help: "Помощь",
    phone: "Номер телефона",
    theme: "Тема",
    themes: { nebo: states.theme.nebo, tetrad: states.theme.tetrad },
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
