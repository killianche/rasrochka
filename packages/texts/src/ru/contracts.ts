// Договоры (E1.4, D-075): мастер оформления, список, карточка, журнал и
// шаблон PDF. Суммы приходят сюда уже строкой («52 468 ₽» — formatRub из
// ядра): каталог не зависит от ядра. Запрещённые слова (кредит, процент, …)
// ловят scripts/check-texts.mjs и тест PDF; знак «%» в договоре бывает только
// в строке «наценка = X % от цены товара» профиля «ДУМ ЧР 2026» (04 §12.5) —
// это тоже проверяет тест PDF.
import { type CLIENT, CONTRACTS, type ContractConfirmMethod } from "@rasrochka/rules";
import { count, plural } from "../format";
import { domain } from "./domain";
import { status } from "./status";

const I = domain.installment;

export const contracts = {
  /** «Это не я» в приложении покупателя (D-081) — для магазина. */
  disputeReason: {
    not_me: "покупатель не оформлял эту рассрочку",
    wrong_terms: "условия не те, о которых договаривались",
    other: "другое",
  } satisfies Record<(typeof CLIENT.disputeReasons)[number], string>,
  newContract: "Новая рассрочка",
  status: status.contract,
  /**
   * Коротко о договоре в строках списков (11.11.2026): товар и шкала «был
   * платёж → следующий». Одни строки — на «Сегодня», в «Рассрочках» и у клиента.
   */
  brief: {
    /** «Холодильник LG GA-B509» или «Холодильник LG GA-B509 · 3 товара». */
    goods: (name: string, n: number) =>
      n > 1 ? `${name} · ${count(n, "товар", "товара", "товаров")}` : name,
    /**
     * Состояние платежа в строке рассрочки (владелец 16.11.2026: «был 16 нояб. / срок
     * 6 нояб.» непонятно; разбор финансиста и хозяина): что с ближайшим платежом.
     */
    late: (days: number) => `Просрочка ${days} дн.`,
    /** Срок прошёл, льготные дни ещё идут — просрочки пока нет. */
    grace: (date: string) => `Ждём с ${date}`,
    today: "Сегодня",
    tomorrow: "Завтра",
    inDays: (days: number) => `Через ${count(days, "день", "дня", "дней")}`,
    next: (date: string) => `Платёж ${date}`,
    first: (date: string) => `Первый платёж ${date}`,
    /** Под отрезками: «оплачено 4 из 10». */
    paidOf: (paid: number, total: number) => `оплачено ${paid} из ${total}`,
    /** Перенесена из тетради: до переноса платили по тетради — «0 из 6» было бы неправдой. */
    leftOf: (n: number) => `осталось ${count(n, "платёж", "платежа", "платежей")}`,
    /** Рядом с подписью, красным: что значат красные отрезки (владелец 17.11.2026). */
    lateOf: (n: number) => `просрочено ${n}`,
    /** Отрезки для диктора. */
    spoken: (paid: number, total: number, late: number) =>
      `Оплачено ${count(paid, "платёж", "платежа", "платежей")} из ${total}${
        late > 0 ? `, просрочено ${count(late, "платёж", "платежа", "платежей")}` : ""
      }`,
  },
  list: {
    searchLabel: "Найти рассрочку",
    searchPlaceholder: "№, ФИО, телефон, паспорт",
    total: (n: number) => count(n, "рассрочка", "рассрочки", "рассрочек"),
    more: "Показать ещё",
    allStatuses: "Все",
    statusFilter: "Статус",
    emptyTitle: "Рассрочек пока нет",
    emptyText: "Оформите первую рассрочку — из калькулятора, карточки покупателя или кнопкой выше.",
    notFoundTitle: "Ничего не нашли",
    notFoundText: "Проверьте номер договора или ищите по последним цифрам телефона.",
    overdue: (sum: string) => `Просрочено ${sum}`,
    nextDue: (date: string) => `Платёж ${date}`,
    total_: (sum: string) => `Итого ${sum}`,
    /** Фильтры (E1.5) — хранятся в адресе страницы. */
    filters: "Фильтры",
    overdueOnly: "С просрочкой",
    seller: "Кто оформил",
    allSellers: "Все сотрудники",
    mine: "Мои",
    from: "Оформлен с",
    to: "по",
    reset: "Сбросить фильтры",
    /** «Осталось 35 500 ₽» */
    left: (sum: string) => `Осталось ${sum}`,
    /** Строка списка: остаток крупно справа, подпись под ним. */
    leftLabel: "осталось",
    totalLabel: "итого",
    /** «Оплачено 40 %» — под полосой; полоса для диктора — с суммами. */
    paidShare: (pct: number) => `Оплачено ${pct} %`,
    paidSpoken: (pct: number, paid: string, total: string) =>
      `Оплачено ${pct} %: ${paid} из ${total}`,
    /** «Просрочка 10 дней · 2 200 ₽» */
    overdueLine: (days: number, sum: string) =>
      `Просрочка ${count(days, "день", "дня", "дней")} · ${sum}`,
    overdueDays: (sum: string, days: string) => `Просрочено ${sum} · ${days}`,
    /** Быстрый фильтр-пилюля над списком (цикл 13): «Просрочка · 20». */
    overdueChip: (n: number) => `Просрочка · ${n}`,
    allChip: (n: number) => `Все · ${n}`,
    quickLegend: "Показать",
    /**
     * Редизайн 10.11.2026 (§5.1 «Рассрочки»): «+ Новая» в шапке, сегмент
     * «Все / Просрочка» со счётчиками, одна подпись колонок, факт строки — одной
     * строкой со знаком; дни просрочки — подсказкой и для диктора.
     */
    newShort: "Новая",
    allSeg: "Все",
    overdueSeg: "Просрочка",
    /** Подпись колонки сумм над списком. */
    remainingColumn: "Остаток",
    /** «Просрочка 2 200 ₽» */
    overdueFact: (sum: string) => `Просрочка ${sum}`,
    /** Подпись кольца оплаты для диктора и подсказки. */
    filtersOpen: "Фильтры: статус, кто оформил, даты",
  },
  steps: {
    client: "Покупатель",
    goods: "Товар",
    terms: "Условия",
    guarantors: "Поручитель",
    review: "Проверка",
    confirm: "Подтверждение",
    down: "Взнос",
    done: "Готово",
    progress: (n: number, total: number) => `Шаг ${n} из ${total}`,
    stepsLabel: "Шаги оформления",
  },
  wizard: {
    title: "Новый договор",
    titleNumber: (number: string) => `Договор ${number}`,
    next: "Дальше",
    back: "Назад",
    saving: "Сохраняем",
    savedDraft: "Черновик сохранён",
    loadError: "Не удалось открыть черновик",
    clientTitle: "Кто покупает",
    clientLead: "Найдите покупателя по номеру или выберите из ваших покупателей.",
    clientSearch: "Найти среди ваших покупателей",
    clientSearchPlaceholder: "ФИО или телефон",
    clientChange: "Другой покупатель",
    clientAddNew: "Нового покупателя — добавить",
    /** Поиск ничего не нашёл — завести клиента из набранного и вернуться в договор. */
    clientCreateFrom: (query: string) => `Добавить «${query}»`,
    clientNoPassport:
      "У покупателя не вписан паспорт — без него договор не оформить. Впишите паспорт в карточке покупателя.",
    clientOpenCard: "Открыть карточку",
    overdueTitle: "У покупателя просрочка в вашем магазине",
    overdueText: (sum: string) =>
      `Просрочено ${sum}. Новая рассрочка не может гасить старую. Оформить можно, только если это не так, — владелец указывает причину.`,
    overdueReason: "Причина (видна в журнале договора)",
    overdueOwnerOnly: "Оформить может только владелец магазина.",
    goodsTitle: "Что покупают",
    goodsSearch: "Найти товар в каталоге",
    goodsSearchPlaceholder: "Название или артикул",
    goodsManual: "Товар не из каталога",
    goodsName: "Название",
    goodsPrice: "Цена, ₽",
    goodsQty: "Количество",
    goodsSerial: "IMEI или серийный номер",
    goodsSerialHint: "По желанию. Попадёт в договор — по нему узнают товар.",
    goodsAdd: "Добавить",
    goodsAddMore: "+ ещё товар",
    goodsRemove: (name: string) => `Убрать «${name}»`,
    goodsEmpty: "Добавьте хотя бы один товар.",
    goodsForbidden: "Золото, серебро, валюту, сертификаты и пополнения в рассрочку не продают.",
    goodsTotal: (sum: string) => `Товаров на ${sum}`,
    termsTitle: "Условия рассрочки",
    termsTariff: "Вариант",
    termsTerm: "Срок",
    termsMonths: (n: number) => `${n} ${plural(n, "месяц", "месяца", "месяцев")}`,
    termsDown: "Первый взнос, ₽",
    termsDownRange: (min: string, max: string) => `от ${min} до ${max}`,
    termsDownZero: "Без взноса",
    termsFirstDue: "Первый платёж",
    termsFirstDueHint: `Число месяца — от 1 до ${CONTRACTS.firstDue.dayMax}: так дата не сдвигается в коротком месяце. Не позже чем через ${CONTRACTS.firstDue.maxDaysAhead} дней.`,
    termsNoTariffs: "Нет вариантов рассрочки под эту цену. Проверьте раздел «Варианты рассрочки».",
    termsClauses: "Дополнительные пункты",
    termsClausesHint: "По желанию. Каждый пункт попадёт в договор с объяснением.",
    guarantorsTitle: "Поручитель",
    guarantorsLead:
      "Поручитель платит, если покупатель не платит. Он соглашается сам в приложении «Рассрочка», после того как вы зафиксируете условия.",
    guarantorsNone: "Без поручителя",
    guarantorsAdd: "Добавить поручителя",
    guarantorsSearch: "Найти поручителя среди покупателей",
    guarantorsRelation: "Кем приходится покупателю",
    guarantorsRelationPlaceholder: "брат, отец, коллега",
    guarantorsRemove: (name: string) => `Убрать поручителя ${name}`,
    guarantorsMax: () => `Не больше ${CONTRACTS.guarantorsMax}`,
    reviewTitle: "Проверьте договор с покупателем",
    reviewLead:
      "Покажите покупателю итог и график. После отправки на подтверждение условия не меняются.",
    reviewInspected: "Покупатель видел товар и проверил его",
    reviewInspectedHint: "Обязательно: без этого договор не подписать.",
    reviewConfirmMethod: "Как покупатель подтвердит",
    reviewByCall: "Покупатель звонит со своего телефона",
    reviewByCallHint:
      "Звонок бесплатный и сразу сбрасывается. Так мы знаем, что телефон — в руках покупателя.",
    reviewByPaper: "Подпись на бумаге",
    reviewByPaperHint: "Распечатайте договор, покупатель подпишет, вы сфотографируете подпись.",
    /** Способы подтверждения по ключам CONTRACT_CONFIRM_METHODS. */
    reviewBy: {
      call: "Покупатель звонит со своего телефона",
      paper: "Подпись на бумаге",
      app: "Покупатель подтвердит в приложении",
    } satisfies Record<ContractConfirmMethod, string>,
    reviewByHint: {
      call: "Звонок бесплатный и сразу сбрасывается. Так мы знаем, что телефон — в руках покупателя.",
      paper: "Распечатайте договор, покупатель подпишет, вы сфотографируете подпись.",
      app: "Покупатель входит в приложение «Рассрочка» по своему номеру, проверяет условия и нажимает «Подтверждаю».",
    } satisfies Record<ContractConfirmMethod, string>,
    appWaiting: "Ждём подтверждения в приложении",
    appWaitingHint: (phone: string) =>
      `Покупатель входит в приложение по номеру ${phone} — договор у него первым на главной. Экран обновится сам.`,
    appDisputed: (reason: string) => `Покупатель ответил «Это не я»: ${reason}.`,
    appDisputedNext:
      "Позвоните покупателю. Если номер в карточке чужой или условия не те — отмените договор и оформите заново. Если покупатель рядом — можно подписать на бумаге.",
    appToCard: "Открыть договор",
    appToPaper: "Покупатель рядом — подписать на бумаге",
    reviewSend: "Зафиксировать условия",
    reviewSending: "Фиксируем",
    confirmCallTitle: "Попросите покупателя позвонить",
    confirmCallLead: (phone: string) => `Покупатель звонит со своего номера ${phone} на номер:`,
    confirmCallWaiting: "Ждём звонок",
    confirmCallDone: "Покупатель подтвердил договор",
    confirmCallAgain: "Начать заново",
    confirmCallStart: "Получить номер для звонка",
    confirmCodeTitle: "Код подтверждения",
    confirmCodeLead: (phone: string) =>
      `Код отправлен покупателю на ${phone}. Покупатель называет его сам.`,
    confirmCodeLabel: "Код из сообщения",
    confirmCodeDemo: (code: string) => `Демо: код ${code}`,
    confirmCodeSubmit: "Проверить код",
    confirmExpires: (sec: number) =>
      `Осталось ${Math.ceil(sec / 60)} ${plural(Math.ceil(sec / 60), "минута", "минуты", "минут")}`,
    confirmPaperTitle: "Подпись на бумаге",
    confirmPaperLead:
      "Распечатайте договор. Покупатель подписывает каждую страницу. Сфотографируйте подписанную последнюю страницу.",
    confirmPaperPrint: "Распечатать договор",
    confirmPaperPhoto: "Сфотографировать подпись",
    confirmPaperUploading: "Загружаем фото",
    confirmPaperDone: "Фото подписи сохранено",
    confirmSwitchToPaper: "Звонок не проходит — подписать на бумаге",
    confirmSwitchToCall: "Подтвердить звонком",
    downTitle: "Первый взнос",
    downLead: (sum: string) => `Покупатель вносит ${sum}. Чем он заплатил?`,
    downNone: "Взноса нет — договор можно начинать.",
    downCash: "Наличными",
    downTransfer: "Переводом",
    downStart: "Начать договор",
    downSaving: "Записываем",
    doneTitle: "Договор оформлен",
    doneLead: (number: string) =>
      `Номер договора — ${number}. Распечатайте договор и график для покупателя.`,
    doneOpen: "Открыть договор",
    doneAnother: "Оформить ещё",
    print: "Распечатать",
    openPdf: "Договор, PDF",
    cancel: "Отменить договор",
    cancelTitle: "Отменить договор?",
    cancelReason: "Причина отмены",
    cancelConfirm: "Отменить договор",
    cancelKeep: "Не отменять",
    offlineStep: "Нет сети: шаг не сохранится. Проверьте связь и нажмите «Повторить».",
  },
  summary: {
    empty: "Итог и график появятся, когда выбраны товар и условия.",
    regular: (payment: string, n: number) => `${payment} × ${n}`,
    total: (sum: string) => `${I.totalPrice.toLowerCase()} ${sum}`,
    price: I.price,
    down: I.downPayment,
    markup: I.markupTotal,
    markupShare: (share: string) => `= ${share} от цены товара`,
    totalPrice: I.totalPrice,
    remaining: I.remaining,
    monthly: I.monthly,
    lastPayment: (sum: string) => `последний — ${sum}`,
    schedule: "График платежей",
    scheduleRow: (n: number) => `${n}-й платёж`,
    fixed: "Цена зафиксирована: после подписи ни наценка, ни платежи не растут.",
    noLateFees: "За опоздание долг не растёт: никаких надбавок.",
  },
  card: {
    title: (number: string) => `Договор ${number}`,
    client: "Покупатель",
    goods: "Товары",
    schedule: "График",
    documents: "Документы",
    journal: "Журнал",
    payments: "Платежи",
    guarantors: "Поручители",
    noGuarantors: "Без поручителя",
    /** «Это не я» в приложении (D-081): плашка в карточке. */
    disputed: (reason: string) => `Покупатель ответил в приложении «Это не я»: ${reason}`,
    disputedNext:
      "Позвоните покупателю. Номер чужой или условия не те — отмените договор и оформите заново; покупатель рядом — подпишите на бумаге.",
    signedBy: {
      otp: "Подтверждён звонком покупателя",
      in_app: "Подтверждён в приложении",
      paper: "Подписан на бумаге",
    },
    continueDraft: "Продолжить оформление",
    /** Клиент подтвердил, взноса ещё нет (D-142): следующий шаг — взнос. */
    continueStart: "Начать договор",
    /**
     * «Тихий статус» подтверждения (D-142): метка под именем клиента вместо
     * большой кнопки; запрос в приложение уходит сам, действия — в «⋯».
     */
    notConfirmed: "Покупатель не подтвердил",
    confirmResend: "Отправить запрос ещё раз",
    confirmCode: "Ввести код покупателя",
    confirmResult: {
      sent: "запрос отправлен",
      recent: "запрос уже отправлен",
      no_app: "приложения нет — введите код",
      confirmed: "уже подтвердил",
      failed: "не отправили, попробуйте ещё раз",
    },
    paid: (sum: string) => `оплачено ${sum}`,
    /** Списано магазином (E1.9): «списано 2 900 ₽». */
    waived: (sum: string) => `списано ${sum}`,
    createdBy: (name: string) => `Оформил ${name}`,
    /** Главная сумма договора (цикл 12, разбор А-4). */
    heroRemaining: "Осталось",
    /** Пилюля просрочки рядом с суммой: «Просрочка 15 000 ₽». */
    overduePill: (amount: string) => `Просрочка ${amount}`,
    /** «Следующий платёж 30 ноября · 9 000 ₽». */
    nextPayment: (date: string, amount: string) => `Следующий платёж ${date} · ${amount}`,
    /**
     * Редизайн 10.11.2026 (§5.1 «Договор», макет web-contract-390): номер — тихо в
     * шапке, товар и статус, клиент карточкой со звонком, герой «Осталось» с
     * сегментной полосой графика, лента графика; условия и «Товар, поручители,
     * документы» — строками, открывают лист снизу.
     */
    heroPaid: (paid: string, total: string) => `Оплачено ${paid} из ${total}`,
    /** Справа от «Осталось»: «из 53 414 ₽» — сколько всего по договору. */
    heroPaidOf: (total: string) => `из ${total}`,
    /** «9 000 ₽ × 6» справа от «График». */
    scheduleSum: (amount: string, n: number) => `${amount} × ${n}`,
    next: "Следующий",
    /** Подвал героя «Осталось»: когда платить и когда платили (10.11.2026). */
    heroNext: "Следующий платёж",
    heroLast: "Последний платёж",
    /**
     * Карточка долга над героем (12.11.2026, владелец выбрал макет «А1» студии):
     * «Просрочено 20 дней», ниже «с 23 октября», сумма справа, «Принять платёж» внутри.
     */
    overdueTitle: (days: number) => `Просрочено ${count(days, "день", "дня", "дней")}`,
    overdueSince: (date: string) => `с ${date}`,
    /**
     * Лента месяцев (12.11.2026, голос владельца): под «Осталось» — части по
     * платежам с подписями месяцев, следующий выделен; внизу карточки — дата и
     * сумма следующего платежа. Сумма не как в месяц (часть внесена, последняя
     * строка меньше) — под ней «в месяц …».
     */
    ribbonDown: "взнос",
    heroNextMonthly: (amount: string) => `в месяц ${amount}`,
    /** Следующий платёж в графике — пометка строки. */
    awaitingPay: "Ждём оплату",
    heroNoPayments: "ещё не было",
    /** Закрытый договор: «Последний платёж 3 ноября · 12 600 ₽». */
    lastPaidLine: (date: string, amount: string) => `Последний платёж ${date} · ${amount}`,
    noPaymentsYet: "Платежей ещё не было",
    conditions: "Условия",
    /**
     * Разделы карточки (голос владельца 11.11.2026): сверху — товар, когда взял
     * и долг; клиент, условия, товар и история — во вкладках.
     */
    tabsLabel: "Разделы договора",
    /**
     * Редизайн 11.11.2026: четыре вкладки вместо шести — график и принятые
     * деньги вместе («Платежи»), товар с условиями вместе.
     */
    tab: {
      payments: "Платежи",
      contract: "Товар и условия",
      client: "Покупатель",
      history: "История",
    },
    /** Первая строка графика — взнос, внесённый при оформлении. */
    downPayment: "Взнос",
    downPaidOn: (date: string) => `при оформлении, ${date}`,
    /** Над графиком (этап 6 «Сейфа», FINANCE.md §5): все принятые деньги, со взносом. */
    receivedLine: (sum: string, withDown: boolean) =>
      withDown ? `Принято ${sum} со взносом` : `Принято ${sum}`,
    /** Во вкладке «Товар и условия» (этап 6: в шапке договора — товар). */
    numberLabel: "Номер договора",
    /** «Взнос 6 499 ₽ + 3 платежа по 20 700 ₽» над графиком. */
    planSummary: (down: string | null, regular: string, n: number) =>
      `${down ? `Взнос ${down} + ` : ""}${count(n, "платёж", "платежа", "платежей")} по ${regular}`,
    /** Номер платежа для диктора: «Платёж 2 из 10». */
    seqSpoken: (n: number, total: number) => `Платёж ${n} из ${total}`,
    /** Под суммой «Следующий платёж»: «28 ноября · 3-й из 10». */
    seqOf: (n: number, total: number) => `${n}-й из ${total}`,
    /** Принятые деньги под графиком: кто, когда, как; сторно — в «⋯». */
    received: "Принятые деньги",
    /** Другие рассрочки клиента — сразу под шапкой (голос владельца 11.11.2026). */
    others: {
      title: "Ещё у покупателя",
      all: "Все рассрочки покупателя",
      left: (amount: string) => `осталось ${amount}`,
      next: (date: string) => `след. ${date}`,
      spoken: (goods: string, state: string) => `${goods}: ${state}`,
    },
    /** Шапка: имя клиента — ссылка на его карточку. */
    clientLink: (name: string) => `Карточка покупателя: ${name}`,
    /** Под названием товара: «Взял 3 октября». */
    takenOn: (date: string) => `Взял ${date}`,
    /** Строка графика оплачена позже срока: «с опозданием 5 дн.». */
    paidLate: (days: number) => `с опозданием ${days} дн.`,
    /** Метка просроченной строки графика: «Просрочка 12 дн.». */
    overdueDays: (days: number) => `Просрочка ${days} дн.`,
    passport: "Паспорт",
    phone: "Телефон",
    clientNote: "Заметка",
    openClient: "Все данные покупателя",
    goodsSeen: (date: string) => `Покупатель видел товар ${date}`,
    tariff: "Вариант рассрочки",
    payDay: "День платежа",
    payDayValue: (day: number) => `${day}-го числа`,
    signedOn: "Подписан",
    noHistory: "Записей пока нет",
    /** «+ ещё 2 товара» под названием первого. */
    moreGoods: (n: number) => `и ещё ${count(n, "товар", "товара", "товаров")}`,
    /** Пункт «Ещё»: печать договора. */
    printMenu: "Распечатать договор",
    document: {
      contract_pdf: "Договор и график",
      schedule_pdf: "Новый график",
      return_act: "Акт возврата",
      signed_scan: "Фото подписи",
      pledge_agreement: "Соглашение о залоге",
      passport: "Паспорт",
      income: "Доход",
      other: "Документ",
      payoff_certificate: "Справка «Долга нет»",
    },
    installmentStatus: {
      upcoming: "впереди",
      due: "сегодня",
      partial: "частично",
      paid: "оплачен",
      overdue: "просрочен",
      waived: "списан",
      cancelled: "отменён",
    },
  },
  events: {
    "contract.draft": "Черновик создан",
    "contract.imported": "Перенесена из тетради",
    "contract.draft_updated": "Черновик изменён",
    "contract.overdue_override": "Оформлен при просрочке покупателя — с причиной",
    "contract.goods_inspected": "Покупатель видел товар",
    "guarantor.added": "Добавлен поручитель",
    "guarantor.removed": "Поручитель убран",
    "guarantor.confirmed": "Поручитель согласился в приложении",
    "guarantor.declined": "Поручитель отказался в приложении",
    "contract.sign_started": "Условия зафиксированы, договор на подтверждении",
    "contract.confirm_started": "Покупателю выдан номер для звонка",
    // Способ — в шапке договора (signedBy): звонок, приложение или бумага.
    "contract.client_confirmed": "Покупатель подтвердил договор",
    "contract.client_disputed": "Покупатель ответил в приложении «Это не я»",
    "contract.signed_paper": "Подписан на бумаге, фото сохранено",
    "contract.activated": "Договор начат",
    "contract.cancelled": "Договор отменён",
    "contract.early_payoff": "Досрочное погашение",
    // Старые записи журнала (D-097): новый график и заявления больше не делаются.
    "contract.restructure": "Новый график: перенесены платежи, сумма долга та же",
    "contract.forgive": "Магазин простил часть долга",
    "contract.return_partial": "Цена уменьшена (возврат части)",
    "contract.return_full": "Товар возвращён, остаток аннулирован",
    // E1.10 (D-085): объяснение покупателя в журнал не пишется — только факт и код.
    "contract.hardship_requested": "Покупатель подал заявление о трудностях",
    "contract.hardship_granted": "Платежи перенесены по заявлению покупателя",
    "contract.hardship_declined": "Заявление покупателя закрыто без переноса",
    "contract.hardship_closed": "Заявление закрыто: договор закрыт",
    "contract.delinquency_set": "Отметка просрочки поставлена",
    "contract.delinquency_cleared": "Отметка просрочки снята",
    // E1.11 (D-048).
    "contract.reminded": "Напомнили со своего телефона",
    // E1.7 (D-133): напоминание приложения покупателю — push или SMS.
    "contract.auto_reminded": "Приложение напомнило покупателю о платеже",
    "contract.payoff_certificate": "Выдана справка «Долга нет»",
    "payment.similar": "Похожий платёж за день — на проверке",
    "payment.similar_resolved": "Похожий платёж проверен",
    "document.issued": "Выдан PDF договора",
    "payment.accepted": "Принят платёж",
    "payment.reversed": "Платёж отменён",
    // Старые записи журнала (D-097): покупатель больше не сообщает об оплате.
    "payment.claimed": "Покупатель сообщил об оплате",
    "payment.claim_confirmed": "Оплата покупателя подтверждена",
    "payment.claim_rejected": "Оплату покупателя не нашли",
    other: "Событие",
  } as Record<string, string>,
  payMethod: {
    cash: "наличными",
    card_transfer: "переводом",
    bank_transfer: "банковским переводом",
    terminal: "через терминал",
    online: "онлайн",
    other: "другое",
  } as Record<string, string>,
  /** Факультативные пункты (04 §12.2, HAL-21): название и объяснение простым языком. */
  clauses: {
    acceleration: {
      title: "Досрочное требование всей суммы",
      text: "Если покупатель может платить, но намеренно не платит, продавец после письменного уведомления и 14 дней ожидания вправе потребовать весь остаток сразу. Остаток при этом не увеличивается.",
    },
    collection_costs: {
      title: "Расходы на взыскание",
      text: "Если покупатель намеренно не платит, он возмещает только фактические расходы продавца на взыскание, уплаченные другим людям или организациям и подтверждённые документами. Это не надбавка к цене.",
    },
  },
  /** Шаблон договора (PDF). Один на платформу; шариатские требования — 04 §12.2. */
  pdf: {
    title: (number: string) => `Договор купли-продажи товара в рассрочку № ${number}`,
    date: (date: string) => `Дата: ${date}`,
    seller: "Продавец",
    buyer: "Покупатель",
    sellerLine: (name: string, inn: string | null, address: string | null, phone: string | null) =>
      [name, inn ? `ИНН ${inn}` : null, address, phone ? `тел. ${phone}` : null]
        .filter(Boolean)
        .join(", "),
    buyerLine: (
      name: string,
      birth: string | null,
      passport: string | null,
      phone: string | null,
    ) =>
      [
        name,
        birth ? `дата рождения ${birth}` : null,
        passport ? `паспорт ${passport}` : null,
        phone ? `тел. ${phone}` : null,
      ]
        .filter(Boolean)
        .join(", "),
    passport: (series: string, number: string) =>
      `серия ${series.slice(0, 2)} ${series.slice(2)} № ${number}`,
    goodsTitle: "1. Товар",
    goodsHead: ["Товар", "Кол-во", "Цена", "Сумма"] as const,
    serial: (s: string) => `IMEI / серийный номер: ${s}`,
    priceTitle: "2. Цена и оплата",
    priceRows: {
      price: `${I.price} при оплате сразу`,
      down: `${I.downPayment} в день подписания`,
      markup: I.markupTotal,
      total: I.totalPrice,
      remaining: `${I.remaining} по графику`,
    },
    markupShare: (share: string) => `Наценка = ${share} от цены товара.`,
    payments: (n: number, regular: string, last: string) =>
      `${I.remaining}: ${I.paymentsPhrase(n, regular, last)}.`,
    scheduleTitle: "3. График платежей",
    scheduleHead: ["№", "Дата", "Сумма"] as const,
    scheduleTotal: "Итого по графику",
    termsTitle: "4. Условия",
    terms: [
      "Цена товара в рассрочку определена при подписании и больше не меняется: ни наценка, ни платежи не растут.",
      "Товар переходит в собственность покупателя в момент подписания договора.",
      "За опоздание с платежом долг не растёт: никаких надбавок и штрафов.",
      "Покупатель может в любой день заплатить досрочно любую сумму, без платы и ограничений.",
      "Платы за оформление, рассмотрение и поручительство нет.",
      "Продавец не продаёт долг покупателя другим лицам.",
      "Товар не был куплен продавцом у покупателя.",
    ],
    inspected: "Покупатель видел товар и проверил его до подписания договора.",
    clausesTitle: "5. Дополнительные пункты",
    clausesNone: "Дополнительных пунктов нет.",
    guarantorsTitle: "6. Поручители",
    guarantorsNone: "Поручителей нет.",
    guarantorLine: (name: string, relation: string | null) =>
      `${name}${relation ? ` (${relation})` : ""} отвечает перед продавцом за уплату долга покупателя по этому договору. Плата за поручительство не берётся.`,
    confirmTitle: "7. Подтверждение",
    confirmText: (phone: string | null) =>
      phone
        ? `Покупатель подтверждает договор звонком со своего телефона ${phone} или подписью на этом документе.`
        : "Покупатель подтверждает договор подписью на этом документе.",
    signatures: "Подписи",
    signSeller: "Продавец",
    signBuyer: "Покупатель",
    signGuarantor: "Поручитель",
    signLine: "подпись / расшифровка",
    page: (n: number, total: number) => `Стр. ${n} из ${total}`,
    footer: (number: string) => `Договор № ${number}`,
  },
  /**
   * Справка «Долга нет» (цикл 11, Д-8): по закрытому договору — магазину в
   * карточке и покупателю в приложении; подлинность — по коду на странице проверки.
   */
  payoff: {
    open: "Справка «Долга нет»",
    /** Кнопка под заголовком плашки у покупателя: говорит, что будет. */
    download: "Скачать справку",
    openLabel: (number: string) => `Скачать справку «Долга нет» по договору ${number}`,
    hint: "Договор закрыт — справку можно показать в другом магазине или в банке.",
    /** Номер справки — номер договора с буквой «С». */
    number: (contract: string) => `${contract}-С`,
    pdf: {
      title: (number: string) => `Справка об отсутствии долга № ${number}`,
      issued: (date: string) => `Дата выдачи: ${date}`,
      seller: "Продавец",
      buyer: "Покупатель",
      contract: (number: string, date: string) =>
        `Договор купли-продажи товара в рассрочку № ${number} от ${date}`,
      goods: "Товар",
      total: "Сумма по договору",
      paid: "Оплачено покупателем",
      /** Скидка за досрочное и прощённая магазином часть (waived_total). */
      waived: "Уменьшено магазином (скидка, прощённая часть)",
      lastPayment: "Последний платёж",
      closed: "Договор закрыт",
      verdictFull:
        "Обязательства покупателя по договору исполнены полностью. Долга перед магазином нет.",
      verdictWaived:
        "Обязательства покупателя по договору исполнены: оплачено полностью то, что осталось после решения магазина уменьшить долг. Долга перед магазином нет.",
      code: (code: string) => `Код проверки: ${code}`,
      checkAt: (url: string) => `Проверить подлинность справки: ${url}`,
      checkNoUrl: "Подлинность проверяется по коду на сайте сервиса «Рассрочка».",
      source: "Справка выдана сервисом «Рассрочка» по данным магазина.",
      footer: (number: string) => `Справка № ${number}`,
    },
    /** Открытая страница проверки по коду (без входа). */
    check: {
      title: "Проверить справку «Долга нет»",
      lead: "Введите код со справки — 16 знаков. Мы покажем, какой магазин её выдал и по какому договору.",
      label: "Код со справки",
      placeholder: "7K2M-9QXA-P4TD-H3WN",
      submit: "Проверить",
      invalidFormat: "Код — 16 знаков: латинские буквы и цифры, например 7K2M-9QXA-P4TD-H3WN",
      valid: "Справка настоящая",
      notFound: "Справки с таким кодом нет. Проверьте код по буквам.",
      revoked:
        "Справка недействительна: после её выдачи по договору снова появился долг. Спросите у магазина новую.",
      store: "Магазин",
      contract: "Договор",
      closed: "Договор закрыт",
      issued: "Справка выдана",
      privacy: "Имя покупателя и суммы здесь не показываем — они есть на самой справке.",
    },
  },
} as const;
