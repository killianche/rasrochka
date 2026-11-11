// Тексты: платежи и касса (E1.5, D-076) — приём у прилавка, сторно, «клиент
// сообщил об оплате», чек клиенту, «Сегодня», касса за день. Суммы и даты
// приходят уже отформатированными (formatRub, formatDate в packages/core).
import { count } from "../format";
import { status } from "./status";

export const payments = {
  method: {
    cash: "Наличные",
    /** СБП по номеру телефона — тоже сюда (М-4). */
    card_transfer: "Перевод по номеру или на карту",
    bank_transfer: "Перевод на счёт",
    terminal: "Терминал",
  },
  /** Плитки способа в окне приёма (редизайн 10.11.2026): коротко; полное — method. */
  methodShort: {
    cash: "Наличные",
    card_transfer: "Перевод",
    bank_transfer: "На счёт",
    terminal: "Терминал",
  },
  /** Нет ответа на денежное действие (В-10): прошло ли — неизвестно, повтор безопасен. */
  unknownOutcome:
    "Не знаем, дошло ли до сервера: связь оборвалась или сервер не ответил. Нажмите «Повторить» — второго платежа не будет.",
  unknownOutcomeReverse:
    "Не знаем, дошло ли сторно до сервера: связь оборвалась или сервер не ответил. Нажмите «Повторить» — второго сторно не будет.",
  accept: {
    open: "Принять",
    openFull: "Принять платёж",
    /** «Мурад Аушев · А-000012» */
    title: "Принять платёж",
    next: (amount: string) => `Очередной платёж ${amount}`,
    left: (amount: string) => `осталось ${amount}`,
    amount: "Сумма, ₽",
    amountHint: (left: string) => `Можно больше очередного платежа, но не больше остатка ${left}`,
    /** Быстрые суммы под полем. */
    quickDue: (amount: string) => `Платёж ${amount}`,
    quickAll: (amount: string) => `Весь остаток ${amount}`,
    method: "Способ",
    comment: "Комментарий",
    /** «Принять 7 100 ₽» */
    submit: (amount: string) => `Принять ${amount}`,
    sending: "Принимаем",
    doneTitle: "Принято",
    doneReceipt: "Чек отправлен клиенту",
    doneNoPhone: "Чек не отправлен: у клиента нет телефона",
    doneReceiptFailed: "Чек не ушёл — SMS не отправилось. Платёж принят",
    doneReceiptSending: "Чек отправляется клиенту",
    doneLeft: (amount: string) => `Осталось ${amount}`,
    doneCompleted: "Договор оплачен полностью",
    done: "Готово",
    /** Экран успеха (цикл 12, А-6): крупно — «Платёж принят», под ним сумма и остаток. */
    doneHeading: "Платёж принят",
    doneLine: (amount: string, rest: string) => `${amount} · ${rest}`,
    amountRequired: "Введите сумму",
    amountTooBig: (left: string) => `Больше остатка: по договору осталось ${left}`,
    notActive: "Принять платёж можно только по действующему договору",
    /**
     * Необычная сумма (цикл 13, PAYMENTS.unusualDueMultiple): «55 430 ₽ — в 5 раз
     * больше, чем к оплате сейчас (9 300 ₽). Проверьте сумму».
     */
    unusual: (amount: string, times: number, due: string) =>
      `${amount} — в ${count(times, "раз", "раза", "раз")} больше, чем к оплате сейчас (${due}). Проверьте сумму`,
    /** «Да, принять 55 430 ₽» */
    unusualConfirm: (amount: string) => `Да, принять ${amount}`,
    fixAmount: "Исправить сумму",
  },
  reverse: {
    open: "Сторно",
    title: (amount: string, date: string) => `Сторно платежа ${amount} от ${date}`,
    lead: "Платёж не удаляется: он останется в журнале с пометкой «сторно» и причиной.",
    reason: "Причина",
    reasonText: "Что случилось",
    reasonTextRequired: "Опишите причину",
    submit: (amount: string) => `Сторно ${amount}`,
    sending: "Отменяем",
    cancel: "Отмена",
    done: (left: string) => `Платёж отменён. Остаток ${left}`,
    reasons: {
      wrong_amount: "Ошибка в сумме",
      wrong_contract: "Не тот договор",
      duplicate: "Принят дважды",
      not_received: "Деньги не поступили",
      other: "Другое",
    },
  },
  status: status.payment,
  kind: {
    down_payment: "Первый взнос",
    regular: "Платёж",
  },
  /** Строка платежа: «Наличные · принял Тимур А.» */
  receivedBy: (who: string) => `принял ${who}`,
  reversedBecause: (reason: string) => `Сторно: ${reason}`,
  /**
   * Чек клиенту (04 §6.3) — SMS. Короткий: одна SMS кириллицей — 70 знаков,
   * длиннее — несколько. Слова «кредит», «процент» и т. п. запрещены (check-texts).
   */
  receipt: {
    sms: (amount: string, store: string, number: string, left: string) =>
      `Принято ${amount} — ${store}, договор ${number}. Осталось ${left}`,
    smsPaidOff: (amount: string, store: string, number: string) =>
      `Принято ${amount} — ${store}, договор ${number}. Рассрочка оплачена полностью`,
    reversedSms: (amount: string, date: string, store: string, reason: string) =>
      `Платёж ${amount} от ${date} отменён магазином ${store}: ${reason}`,
  },
} as const;

export const today = {
  title: "Сегодня",
  /** «Сегодня, 4 ноября» */
  heading: (date: string) => `Сегодня, ${date}`,
  overdue: "Просрочка",
  /** Первые шаги нового магазина (В-1). */
  setup: {
    title: "Первые шаги",
    lead: (left: number) =>
      left === 0
        ? "Всё готово — оформляйте рассрочки."
        : `До первой рассрочки — ${count(left, "шаг", "шага", "шагов")}. Ждать проверки магазина не нужно.`,
    tariffs: "Задайте варианты рассрочки",
    tariffsHint: "Сроки и наценка — один раз, платёж в месяц посчитается сам",
    products: "Добавьте товары",
    productsHint: "Можно и без каталога: договор оформляется на любой товар",
    staff: "Пригласите продавца или кассира",
    staffHint: "По номеру телефона: он войдёт в кабинет и примет приглашение",
    contract: "Оформите первый договор",
    contractHint: "Клиент, товар, условия и подтверждение клиента",
    optional: "по желанию",
    done: "Сделано",
  },
  dueToday: "Ждём сегодня",
  /** «Это не я» в приложении покупателя (D-081). */
  disputes: "Клиент не подтвердил",
  /**
   * «Проверьте» (D-092, цикл 13): похожий приём (тот же договор, сумма и день) и
   * приём без сети, который сервер не принял. Решение — с причиной, в журнал.
   */
  checks: {
    title: "Проверьте",
    hint: "Деньги могли прийти дважды или вернуться клиенту. Решите — и строка уйдёт",
    open: "Проверить",
    /** «5 600 ₽ дважды сегодня» */
    similarLine: (amount: string) => `${amount} дважды за день`,
    /** «Не принят без сети: договор уже закрыт» */
    rejectedLine: (amount: string, why: string) => `${amount} не принят: ${why}`,
    /** «Хадижат Б. · 10:05» */
    who: (name: string, time: string) => `${name} · ${time}`,
    offline: "без сети",
    and: " и ",
    unknownStaff: "Сотрудник",
    first: "Первый приём",
    second: "Второй приём",
    similarTitle: (number: string) => `Два приёма по ${number}`,
    rejectedTitle: (number: string) => `Приём без сети по ${number}`,
    rejectedTitleNoContract: "Приём без сети",
    decision: "Что это было",
    different: "Разные платежи — клиент правда заплатил дважды",
    duplicate: "Ошибка — второй приём лишний, сторно",
    differentNote: "Почему разные",
    rejectedLead:
      "Кассир принял деньги без сети, но сервер платёж не принял. Деньги у кассира: верните их клиенту или внесите платёж заново.",
    rejectedNote: "Что сделали с деньгами",
    noteRequired: "Напишите причину — она останется в журнале",
    save: "Сохранить",
    resolve: "Разобрался",
    /** Почему сервер не принял (код отказа → слова). */
    why: {
      RS412: "договор уже закрыт или не действует",
      RSP02: "сумма больше остатка",
      RSP03: "больше очередного платежа",
      RSP09: "часы телефона спешили",
      RSP10: "пролежал на телефоне слишком долго",
      RS404: "договора больше нет",
      "contract.not_found": "договора больше нет",
      other: "отказ сервера",
    } as Record<string, string>,
  },
  disputeReason: (reason: string) => `«Это не я»: ${reason}`,
  /** Срок прошёл, льготные дни ещё идут — не просрочка (К-1). */
  dueWas: (date: string) => `срок был ${date}`,
  /** «12 дней» */
  overdueDays: (days: number) => count(days, "день", "дня", "дней"),
  /** Пилюля в строке очереди (цикл 12): «Просрочка · 40 дней». */
  overduePill: (days: number) =>
    `${status.schedule.overdue} · ${count(days, "день", "дня", "дней")}`,
  /**
   * Строка очереди должников (11.11.2026): сумма справа — именно просроченное,
   * с подписью; весь долг и когда платил — фактами под именем.
   */
  overdueAmount: "просрочено",
  overdueSpoken: (amount: string, debt: string) => `Просрочено ${amount} из долга ${debt}`,
  debtTotal: (amount: string) => `долг ${amount}`,
  paidSince: (date: string) => `платил ${date}`,
  neverPaid: "ни разу не платил",
  /** Короткая пилюля в строке «Сегодня» приложения магазина: «40 дн.»; полное — overduePill. */
  overdueShort: (days: number) => `${days} дн.`,
  call: "Позвонить",
  /** «Позвонить Беслану Ц.» — для экранного диктора */
  callLabel: (who: string) => `Позвонить: ${who}`,
  /** «WhatsApp: Беслан Ц.» — кнопка рядом со звонком, для диктора (D-101). */
  whatsappLabel: (who: string) => `WhatsApp: ${who}`,
  acceptLabel: (who: string, amount: string) => `Принять ${amount}: ${who}`,
  /** «С кого начинать» (E1.9б, D-084): очередь должников по правилу COLLECTIONS.priority. */
  queue: {
    title: "С кого начинать",
    why: {
      amount_x_days: "Сначала — у кого долг больше и просрочка дольше",
      days: "Сначала — у кого просрочка дольше",
      amount: "Сначала — у кого долг больше",
    },
    /** «Все просрочки · 20» — ссылка на «Договоры» с фильтром. */
    all: (n: number) => `Все просрочки · ${n}`,
    /** Нет телефона — главное действие строки «Принять», звонить некуда. */
    noPhone: "нет телефона",
  },
  /** Прогноз по графикам (E1.9б): что должны заплатить, а не обещание. */
  forecast: {
    title: "Придёт по графику",
    week: "Ближайшие 7 дней",
    month: (month: string) => `До конца месяца (${month})`,
    weeks: "По неделям",
    months: "По месяцам",
    /** «4–10 ноября» */
    range: (from: string, to: string) => `${from} – ${to}`,
    note: "Это суммы по графикам договоров, если все заплатят вовремя. Просроченное — в «Возрасте долга».",
    /** Столбики на «Сегодня» (цикл 11): ближайшие недели, «Подробнее» — экран прогноза. */
    glance: (weeks: number) => `Ближайшие ${count(weeks, "неделя", "недели", "недель")}`,
    /** Экран прогноза: переключатель и список платежей периода. */
    pageTitle: "Придёт по графику",
    byWeeks: "По неделям",
    byMonths: "По месяцам",
    pickBar: "Нажмите на столбик — покажем, кто должен заплатить",
    /** Сумма над столбиками экрана прогноза: «За 6 недель», «За 3 месяца». */
    aheadWeeks: (n: number) => `За ${count(n, "неделю", "недели", "недель")}`,
    aheadMonths: (n: number) => `За ${count(n, "месяц", "месяца", "месяцев")}`,
    /** «5–11 ноября · 3 платежа на 27 000 ₽» */
    period: (range: string, payments: string, amount: string) =>
      `${range} · ${payments} на ${amount}`,
    periodEmpty: (range: string) => `${range} — по графику никто не платит`,
    /** Подпись пустого столбика. */
    barEmpty: "нет",
  },
  aging: {
    title: "Возраст долга",
    total: (amount: string) => `Всего ${amount}`,
    /** «1–7 дней», «больше 90 дней» */
    bucket: (from: number, to: number | null) =>
      to === null
        ? `Больше ${count(from - 1, "дня", "дней", "дней")}`
        : `${from}–${count(to, "день", "дня", "дней")}`,
    contracts: (n: number) => count(n, "договор", "договора", "договоров"),
    empty: "Просрочек нет",
    /** Под лесенкой (11.11.2026): «Больше 90 дней — 38 % долга». */
    oldShare: (bucket: string, pct: number) => `${bucket} — ${pct} % долга`,
    /** «8–30 дней: 9 900 ₽, 2 договора» — часть полосы для диктора и легенды. */
    part: (bucket: string, amount: string, contracts: string) =>
      `${bucket}: ${amount}, ${contracts}`,
  },
  byStaff: "Кто сколько принял",
  staffNoName: "Без имени",
  dayTotal: "Итог дня",
  /** Главная цифра «Сегодня» в приложении магазина (цикл 13): принято и сколько ещё ждём. */
  hero: {
    label: "Принято сегодня",
    /** «ждём ещё 47 300 ₽ · 5 клиентов» */
    waiting: (amount: string, n: number) =>
      `ждём ещё ${amount} · ${count(n, "клиент", "клиента", "клиентов")}`,
    /** «3 платежа» под суммой, когда ждать уже некого. */
    done: (n: number) => `${count(n, "платёж", "платежа", "платежей")} · больше никого не ждём`,
  },
  /** «принято 21 300 ₽ · 3 платежа» */
  dayTotalText: (amount: string, n: number) =>
    `принято ${amount} · ${count(n, "платёж", "платежа", "платежей")}`,
  toCash: "Касса за день",
  emptyTitle: "Сегодня никто не должен платить",
  emptyText: "Просрочек нет, сообщений об оплате нет.",
  toContracts: "Все договоры",
  blockEmpty: "Нет",
  /**
   * Веб «Сегодня» после редизайна 10.11.2026 (docs/reviews/2026-11-10-redesign.md
   * §5.1): меньше слов — герой «Пришло сегодня», плитка «Просрочено», короткие
   * подписи карточек. Полные строки (принято / сторно, причины порядка) — в
   * подсказках, для диктора и на своих экранах.
   */
  web: {
    received: "Пришло сегодня",
    /** «Ждём ещё» + сумма жирно. */
    waiting: "Ждём ещё",
    /** «от 3 клиентов» — после суммы «Ждём ещё»: сколько людей ещё должны заплатить. */
    waitingFrom: (n: number) => `от ${count(n, "клиента", "клиентов", "клиентов")}`,
    overdue: "Просрочено",
    /** «Все просрочки: 5 договоров» — подпись ссылки для диктора. */
    overdueLink: (contracts: string) => `Все просрочки: ${contracts}`,
    /** «24 платежа, 1 сторно» */
    cashSub: (n: number, reversed: number) =>
      reversed === 0
        ? count(n, "платёж", "платежа", "платежей")
        : `${count(n, "платёж", "платежа", "платежей")}, ${reversed} сторно`,
    /** «61 500 ₽ за 4 недели» */
    forecastSub: (amount: string, weeks: number) =>
      `${amount} за ${count(weeks, "неделю", "недели", "недель")}`,
    /** Подпись сортировки очереди на ПК — коротко; полное — подсказкой. */
    sortShort: "Сначала большой долг",
    more: (who: string) => `Ещё: ${who}`,
  },
} as const;

export const cash = {
  title: "Касса за день",
  /** Заголовок экрана: день — в переключателе под ним. */
  short: "Касса",
  acceptedLabel: "Принято",
  reversedLabel: "Сторно",
  /** «Касса · 4 ноября» */
  heading: (date: string) => `Касса · ${date}`,
  prevDay: "Предыдущий день",
  nextDay: "Следующий день",
  /** Касание даты — выбор дня (цикл 11, «‹ 5 ноября ›»). */
  pickDay: (date: string) => `Касса за ${date}. Выбрать другой день`,
  total: "Итог дня",
  /** «3 платежа» */
  payments: (n: number) => count(n, "платёж", "платежа", "платежей"),
  /** «принято: 3 платежа на 21 300 ₽» — итог дня = принято − сторно. */
  accepted: (payments: string, amount: string) => `принято: ${payments} на ${amount}`,
  /** «сторно: 1 на 7 100 ₽» */
  reversed: (n: number, amount: string) => `сторно: ${n} на ${amount}`,
  byMethod: "По способам",
  byStaff: "По сотрудникам",
  /** Подпись под суммой дня (цикл 13, А-9): одна сумма крупно, под ней — сколько платежей. */
  countLine: (payments: string) => payments,
  /** «Сторно за день · 1 на 1 000 ₽» — раскрывается списком (Б-3 цикла 13). */
  reversalsTitle: (n: number, amount: string) =>
    `Сторно: ${count(n, "платёж", "платежа", "платежей")} на ${amount}`,
  reversalsHint: "кто, кому и почему",
  /** «А-000004 · 1 000 ₽ · 10:05» */
  reversalLine: (number: string, amount: string, time: string) => `${number} · ${amount} · ${time}`,
  /** «Сторно: Хадижат Б. · принимала она же» */
  reversalBy: (by: string) => `Сторно: ${by}`,
  reversalReceived: (who: string) => `принимал(а): ${who}`,
  onlyOwn: "Вы видите свои платежи. Кассу всех сотрудников видит владелец.",
  emptyTitle: "За этот день платежей нет",
  emptyText: "Принятые платежи появятся здесь сразу.",
  /** Выгрузка для бухгалтера (цикл 11, Д-8): файл Excel за месяц. */
  export: {
    open: "Выгрузить за месяц",
    title: "Выгрузка для бухгалтера",
    lead: "Файл Excel за месяц: итоги по дням — как в «Кассе», платежи, сторно с причиной, списания и договоры. Паспортов в файле нет.",
    month: "Месяц",
    submit: "Скачать файл",
    done: "Файл скачан",
    /** Имя файла: «Касса Электроника Назрань 2026-11.xlsx» */
    fileName: (store: string, month: string) => `Касса ${store} ${month}.xlsx`,
    sheets: {
      days: "Итоги по дням",
      payments: "Платежи",
      reversals: "Сторно",
      adjustments: "Списания",
      contracts: "Договоры",
    },
    /** Колонки листов: бухгалтер сверяет их с кассовой книгой и 1С. */
    columns: {
      day: "Дата",
      acceptedKop: "Принято, ₽",
      acceptedCount: "Платежей",
      reversedKop: "Сторно, ₽",
      reversedCount: "Сторно, шт.",
      netKop: "Итог дня, ₽",
      paidOn: "Дата приёма",
      time: "Время",
      contract: "Договор",
      buyer: "Покупатель",
      amountKop: "Сумма, ₽",
      method: "Способ",
      kind: "Вид",
      receivedBy: "Принял",
      status: "Состояние",
      reversedOn: "Дата сторно",
      reason: "Причина",
      reversedBy: "Кто сделал",
      adjustedOn: "Дата",
      adjustment: "Что сделано",
      signedOn: "Дата договора",
      goods: "Товары",
      priceKop: "Цена товара, ₽",
      downKop: "Первый взнос, ₽",
      markupKop: "Наценка за весь срок, ₽",
      totalKop: "Сумма по договору, ₽",
      termMonths: "Срок, мес.",
      remainingKop: "Остаток сейчас, ₽",
      contractStatus: "Статус сейчас",
    },
    /** Итоговая строка листа. */
    totalRow: "Итого",
    /** Платёж в листе «Платежи», который потом сторнировали. */
    paymentReversed: "сторнирован",
    paymentOk: "принят",
    /** Списание по виду операции (contract_adjustments.kind). */
    adjustmentKind: {
      early_payoff: "Скидка за досрочное погашение",
      forgiveness: "Простить часть долга",
      return_full: "Возврат товара",
      return_partial: "Уменьшить цену",
      bad_debt: "Долг списан",
      restructure: "Новый график",
      acceleration: "Весь остаток к оплате сразу",
    } as Record<string, string>,
    noDays: "За этот месяц движения денег не было — файл всё равно с заголовками.",
  },
} as const;
