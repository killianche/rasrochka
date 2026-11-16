// Тексты: products — список товаров, карточка, цена пачкой, проверка полей.
// Кто может менять товары — из матрицы прав (@rasrochka/rules), а не словами.
import { ORG_ACTIONS } from "@rasrochka/rules";
import { list, plural } from "../format";
import { common } from "./common";
import { domain } from "./domain";
import { sections } from "./sections";

/** «владелец и продавец» — кто меняет товары. */
const editors = () => list(ORG_ACTIONS["products.edit"].map((r) => domain.role[r].toLowerCase()));

/** «1 товар», «3 товара», «5 товаров» — слово при числе. */
const nominative = (n: number) => plural(n, "товар", "товара", "товаров");
/** После «у», «из»: «у 1 товара», «у 5 товаров». */
const genitive = (n: number) => plural(n, "товара", "товаров", "товаров");

export const products = {
  words: { nominative, genitive },
  /** Автоартикул платформы — с русской «Т»: «Т-000124». */
  autoSkuPrefix: "Т-",
  toList: "К товарам",
  addProduct: "Добавить товар",
  importExcel: "Загрузить из Excel",
  noAccess: {
    /** «Фото добавляют владелец и продавец» */
    photosTitle: () => `Фото добавляют ${editors()}`,
    photosText: "Если фото нужно добавить вам, попросите владельца магазина сменить вашу роль.",
  },
  filter: {
    legend: "Какие товары показать",
    all: common.all,
    active: domain.product.inSale,
    hidden: "Скрытые",
    noPhoto: "Без фото",
    archived: "Архив",
  },
  /** Пустой фильтр без поиска. */
  emptyFilter: {
    active: { title: "В продаже ничего нет", text: "Все товары скрыты или в архиве." },
    hidden: {
      title: "Скрытых товаров нет",
      text: "Скрытый товар не виден в продаже, но не удалён.",
    },
    noPhoto: { title: "У всех товаров есть фото", text: "Здесь появятся товары без фото." },
    archived: {
      title: "Архив пуст",
      text: "Сюда попадают убранные товары — их можно вернуть одной кнопкой.",
    },
  },
  stock: {
    inStock: "В наличии",
    onOrder: "Под заказ",
    out: "Нет в наличии",
  },
  list: {
    searchLabel: common.productSearch.label,
    searchPlaceholder: common.productSearch.placeholder,
    noTariffs: "Платёж в месяц появится, когда будут варианты рассрочки.",
    empty: {
      title: sections.products.empty.title,
      text: "Добавьте товары, чтобы быстрее оформлять рассрочки: платёж в месяц по вашим вариантам рассрочки посчитается сам. Рассрочку можно оформить и на товар, которого здесь нет.",
    },
    notFound: {
      showAll: "Показать все товары",
      text: "Проверьте написание или поищите по артикулу или штрихкоду.",
    },
    /** «Выбрать все загруженные (40)» */
    selectAll: (n: number) => `Выбрать все загруженные (${n})`,
    label: "Товары",
    loadingMore: "Загружаем ещё…",
    /** «Не все товары загрузились. Проверьте связь» */
    loadMoreFailed: (reason: string | null) =>
      `Не все товары загрузились. ${reason ?? "Проверьте связь"}`,
    /** Флажок у строки: «Выбрать «…»». */
    select: (title: string) => `Выбрать «${title}»`,
    hiddenBadge: "Скрыт",
    /** Площадка не показала товар покупателям (D-129). */
    rejectedBadge: "Отклонён площадкой",
    archivedBadge: domain.product.archived,
  },
  /** Вид списка: карточки, как на витрине, или строки. Выбор запоминается. */
  view: {
    legend: "Как показать товары",
    cards: "Карточки",
    list: "Список",
  },
  /** Карточка товара в сетке. */
  card: {
    /** «от 4 990 ₽/мес» — крупно в карточке. */
    monthly: (monthly: string) => `от ${monthly}/мес`,
    /** «12 мес. · взнос 5 000 ₽ · наценка 9 000 ₽» — тот же вариант (D-054). */
    terms: (months: number, down: string, markup: string) =>
      `${months} мес. · взнос ${down} · наценка ${markup}`,
    addPhoto: "Добавить фото",
    noPhoto: "Без фото",
    /** Плитка «+ Добавить товар» первой в сетке. */
    addHint: "Фото, название и цена",
    /** Режим выбора для действий сразу с несколькими. */
    select: "Выбрать",
    selectDone: "Готово",
    showMore: "Показать ещё",
  },
  /** Быстрое добавление: фото, название и цена — остальное потом в карточке. */
  quickAdd: {
    lead: "Фото, название и цена. Остальное — потом, в карточке товара.",
    photos: "Фото",
    photosHint: "Можно пропустить",
    saveAndMore: "Сохранить и добавить ещё",
    /** «В рассрочку — от 4 990 ₽ в месяц, 12 месяцев» — под ценой. */
    priceQuick: (monthly: string, months: string) =>
      `В рассрочку — от ${monthly} в месяц, ${months}`,
    allFields: "Заполнить подробно",
    /** «Добавили «…»» */
    added: (title: string) => `Добавили «${title}»`,
  },
  more: {
    /** Одно меню для файлов: Excel, фото папкой, выгрузка, образец. */
    upload: "Загрузить",
    export: "Выгрузить товары в Excel",
    photos: "Фото папкой или архивом",
    template: "Скачать образец Excel",
    preparing: "Готовим файл…",
    downloadFailed: common.fileDownloadFailed,
  },
  /** Последняя загрузка Excel над списком. */
  lastImport: {
    running: (file: string) => `Идёт загрузка «${file}»`,
    failed: (file: string) => `Загрузка «${file}» прервалась`,
    /** «Загрузили «…»: новых 3, обновлено 5» — числа уже с разрядами. */
    done: (file: string, counts: { created: string; updated: string } | null) =>
      `Загрузили «${file}»${counts ? `: новых ${counts.created}, обновлено ${counts.updated}` : ""}`,
    /** « · фото 3 из 10» */
    photos: (done: string, total: string) => ` · фото ${done} из ${total}`,
    resume: "Продолжить",
    openUndo: "Открыть · можно отменить",
    open: "Открыть",
  },
  /** «от X» в строке списка (D-054). */
  payment: {
    cashOnly: domain.product.cashOnly,
    counting: "Считаем платёж…",
    tariffsFailed: "Варианты рассрочки не загрузились",
    noTariff: "Нет варианта для этой цены",
    /** «от 4 990 ₽ в месяц · 12 мес.» */
    main: (monthly: string, months: number) => `от ${monthly} в месяц · ${months} мес.`,
    /** «взнос 5 000 ₽, наценка 9 000 ₽» */
    detail: (down: string, markup: string) => `взнос ${down}, наценка ${markup}`,
  },
  price: {
    /** «Цена «…»: 45 990 ₽ → 44 990 ₽» — суммы уже с ₽ (formatRub из packages/core). */
    changed: (title: string, before: string, after: string) =>
      `Цена «${title}»: ${before} → ${after}`,
    /** Кнопка цены: «Цена 45 990 ₽, изменить» */
    editLabel: (price: string) => `Цена ${price}, изменить`,
    saveFailed: "Цену не сохранили. Повторите",
    inputLabel: (title: string) => `Новая цена «${title}», рублей`,
    invalid: "Целые рубли, например 45 990",
    keys: "Enter — сохранить, Esc — отмена",
  },
  notice: {
    undoFailed: "Не получилось отменить. Проверьте связь и повторите",
    undoing: "Отменяем",
    undo: "Отменить",
  },
  bulk: {
    archived: (n: number) => `В архиве: ${n} ${nominative(n)}`,
    restored: (n: number) => `Вернули из архива: ${n} ${nominative(n)}`,
    /** Границы — уже с ₽ (formatRub). */
    clamped: (n: number, clamped: number, min: string, max: string) =>
      `Цены изменены у ${n} ${genitive(n)}. У ${clamped} цена упёрлась в границу: не дешевле ${min} и не дороже ${max}`,
    done: (n: number) => `Готово: изменено ${n} ${nominative(n)}`,
    selected: (n: number) => `Выбрано: ${n}`,
    restore: domain.product.restore,
    changePrice: "Изменить цену",
    stock: common.fields.stock,
    inSale: domain.product.inSale,
    show: "Показывать",
    hide: "Скрыть",
    installment: common.fields.installment,
    installmentOn: "Можно в рассрочку",
    installmentOff: domain.product.cashOnly,
    archive: "В архив",
    clear: "Снять выбор",
  },
  /** Окно «Изменить цену» у выбранных. */
  bulkPrice: {
    title: (n: number) => `Изменить цену у ${n} ${genitive(n)}`,
    how: "Как изменить",
    up: "Дороже",
    down: "Дешевле",
    set: "Одна цена для всех",
    unitLegend: "В чём",
    unitPercent: "% от цены",
    unitRub: "в рублях",
    fieldSet: "Новая цена, ₽",
    fieldPercent: "На сколько, %",
    fieldRub: "На сколько, ₽",
    hintSet: "Например, 9 990",
    hintPercent: (up: boolean) => `Например, 10 — ${up ? "дороже" : "дешевле"} на 10 %`,
    hintRub: (up: boolean) => `Например, 500 — ${up ? "дороже" : "дешевле"} на 500 ₽`,
    /** «Например, «…»: 45 990 ₽ → 49 990 ₽» — суммы уже с ₽ (formatRub). */
    sample: (title: string, before: string, after: string) =>
      `Например, «${title}»: ${before} → ${after}`,
    applying: "Меняем",
    apply: "Применить",
    errors: {
      price: "Цена — целыми рублями, например 9 990",
      percent: "Только число, например 10 или 2,5",
      /** «Снизить можно не больше чем на 90 %» */
      downMax: (pct: number) => `Снизить можно не больше чем на ${pct} %`,
      upMax: (pct: number) => `Поднять можно не больше чем на ${pct} %`,
      rub: "Сумма — целыми рублями, например 500",
    },
  },
  /** Карточка товара: просмотр и форма. */
  editor: {
    noAccess: "Добавлять и менять товары могут владелец магазина и продавец.",
    whoEdits: "Менять товары могут владелец магазина и продавец.",
    /** Проверка витрины (D-129). */
    moderationPending:
      "На проверке площадки: у нового магазина покупатели увидят товар после проверки.",
    moderationRejected: (reason: string | null) =>
      `Площадка не показала товар покупателям${reason ? `: «${reason}»` : ""}. Исправьте и сохраните — товар снова уйдёт на проверку.`,
    stock: common.fields.stock,
    archived: domain.product.archived,
    hidden: "Скрыт из продажи",
    photosLabel: common.fields.photos,
    about: "О товаре",
    leaveDraft: "Товар не сохранён. Уйти? Введённое останется на этом компьютере",
    leaveUnsaved: common.form.leaveUnsaved,
    /** «Товар сохранён, но не загрузились фото: 2. …» */
    photosLeft: (n: number) =>
      `Товар сохранён, но не загрузились фото: ${n}. Проверьте связь и нажмите «Сохранить» ещё раз`,
    untitled: "Товар",
    newTitle: "Новый товар",
    restored: "Вернули то, что вы начали вводить в прошлый раз.",
    startOver: "Начать заново",
    titleHint: "Как на ценнике, например «Samsung Galaxy A55 8/256»",
    priceLabel: "Цена при оплате сразу, ₽",
    /** «В рассрочку — от 4 990 ₽ в месяц, 12 месяцев. Все сроки — в расчёте» */
    priceQuick: (monthly: string, months: string) =>
      `В рассрочку — от ${monthly} в месяц, ${months}. Все сроки — в расчёте`,
    priceHint: "Её покупатель увидит как цену товара",
    photosSaved: (max: number) =>
      `Первое — главное. До ${max} снимков, мы уменьшим их сами. Фото сохраняются сразу.`,
    photosQueued: (max: number) =>
      `Первое — главное. До ${max} снимков, мы уменьшим их сами. Загрузятся после сохранения.`,
    phoneHint: "Фото в телефоне? Покажем QR-код",
    phoneHintNew: "Фото в телефоне? После сохранения можно будет снять телефоном по QR-коду.",
    sale: "Продажа",
    installmentOn: "Можно купить в рассрочку",
    showInSale: "Показывать в продаже (снимите, чтобы скрыть товар, не удаляя)",
    /** Раздел витрины (D-110): выбор из дерева или «Подобрать сам». */
    category: "Раздел на витрине",
    categoryAuto: "Подобрать сам",
    /** Подсказка под выбором «Подобрать сам»: что подобрано сейчас. */
    categoryNow: (name: string) => `Сейчас: ${name}`,
    categoryAutoHint: "Подберём по названию товара",
    categoryLocked: "Раздел поставила площадка — поменять его может только она",
    categoriesFailed: "Разделы не загрузились",
    /** Раздел товара, которого больше нет в списке выбора: «Часы (раздел закрыт)». */
    categoryClosed: (name: string) => `${name} (раздел закрыт)`,
    details: "Подробнее",
    detailsText: "Всё здесь — необязательно.",
    /** «Артикул · необязательно» */
    optional: (label: string) => `${label} ${common.optional}`,
    description: common.fields.description,
    /** «Пусто — присвоим сами, например Т-000124» */
    skuHint: (example: string) => `Пусто — присвоим сами, например ${example}`,
    barcodeHint: "Цифры под полосками на коробке",
    checkFields: common.form.checkFields,
    queued: (n: number) => `Фото загрузятся после сохранения: ${n}`,
    saving: common.form.saving,
    restore: domain.product.restore,
    archive: "Убрать в архив",
    archivedNote: "Товар в архиве: в продаже его нет, договоры и история остались.",
  },
  /** Характеристики товара в кабинете (витрина, 0053). */
  attributes: {
    title: "Характеристики",
    hint: "Покупатель увидит их в карточке товара. Например «Память — 256 ГБ».",
    name: "Название",
    value: "Значение",
    namePlaceholder: "Память",
    valuePlaceholder: "256 ГБ",
    add: "Добавить строку",
    /** «Убрать «Память»» */
    remove: (name: string) => (name ? `Убрать «${name}»` : "Убрать строку"),
    suggest: "Часто указывают:",
    max: (n: number) => `Не больше ${n} строк`,
    duplicate: "Такое название уже есть",
    needBoth: "Заполните название и значение — или уберите строку",
    /** Подписи полей строки для диктора: «Название, строка 2». */
    rowName: (n: number) => `Название, строка ${n}`,
    rowValue: (n: number) => `Значение, строка ${n}`,
    /**
     * Подсказки названий по корню раздела товара (slug в categories, 0055);
     * незнакомый корень и товар без раздела — other.
     */
    hints: {
      phones: ["Бренд", "Память", "Оперативная память", "Экран", "Камера", "Цвет", "Гарантия"],
      "tv-audio": ["Бренд", "Диагональ", "Разрешение", "Мощность", "Цвет", "Гарантия"],
      computers: ["Бренд", "Процессор", "Оперативная память", "Диск", "Экран", "Цвет", "Гарантия"],
      appliances: [
        "Бренд",
        "Мощность",
        "Объём",
        "Размеры",
        "Система разморозки",
        "Класс энергопотребления",
        "Цвет",
        "Гарантия",
      ],
      furniture: ["Бренд", "Материал", "Размеры", "Цвет", "Спальное место", "Гарантия"],
      auto: ["Бренд", "Размер", "Сезон", "Страна", "Гарантия"],
      other: ["Бренд", "Страна", "Цвет", "Размеры", "Гарантия"],
    } as Readonly<Record<string, readonly string[]>> & { other: readonly string[] },
  },
  /** Фото в карточке товара. */
  editorPhotos: {
    tooMany: (max: number) => `Не больше ${max} фото — лишние не добавлены`,
    uploadFailed: "Фото не загрузилось. Проверьте связь и повторите",
    orderFailed: "Порядок не сохранился, повторите",
    removeFailed: "Фото не убралось, повторите",
    label: "Фото товара",
    /** alt плитки: «Фото 2» */
    alt: (n: number) => `Фото ${n}`,
    main: "Главное",
    notUploaded: "Не загрузилось",
    left: (n: number) => `Фото ${n} левее`,
    remove: (n: number) => `Убрать фото ${n}`,
    right: (n: number) => `Фото ${n} правее`,
    none: "Фото нет.",
    uploading: "Загружаем фото",
    add: "Добавить фото",
    drop: "Перетащите снимки сюда, вставьте (Ctrl+V) или выберите на компьютере",
    full: (max: number) => `Уже ${max} фото — чтобы добавить новое, уберите одно.`,
  },
  /** Мини-калькулятор в карточке (D-053). */
  mini: {
    off: "Рассрочка для этого товара выключена — только оплата сразу.",
    noPrice: "Укажите цену — здесь появится платёж в месяц.",
    tariffsFailed: "Не удалось загрузить варианты рассрочки.",
    noTariff: "Для такой цены нет вариантов рассрочки.",
    /** «Вариант «…», при наименьшем взносе» */
    byTariff: (name: string) => `${domain.installment.byTariff(name)}, при наименьшем взносе`,
    tableCaption: domain.installment.byTermCaption,
    monthly: domain.installment.monthlyShort,
    total: domain.installment.total,
    downFrom: (rub: string) => `${domain.installment.downPayment} от ${rub}`,
    otherDown: "Посчитать с другим взносом — в калькуляторе",
    /** «Цена товара 45 990 ₽» */
    price: (rub: string) => `${domain.installment.price} ${rub}`,
  },
  /** Проверка полей карточки. */
  validation: {
    titleEmpty: "Как называется товар? Например, «Samsung Galaxy A55»",
    /** «Не длиннее 200 символов» */
    tooLong: (n: number) => `Не длиннее ${n} символов`,
    priceEmpty: "Укажите цену при оплате сразу",
    priceInvalid: "Цена — целыми рублями, только цифры, например 45 990",
    barcode: common.validation.barcode,
    general: "Не удалось сохранить товар. Проверьте поля и повторите",
    field: "Проверьте это поле",
  },
} as const;
