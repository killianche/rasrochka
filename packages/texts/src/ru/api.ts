// Тексты ошибок сервера (поле message ответа API, docs/12 §1): маршруты API
// берут их отсюда. Код ошибки стабилен для программы, текст — для человека.
import { PRODUCTS, REGISTRATION, TARIFFS } from "@rasrochka/rules";
import { count, groupNumber } from "../format";
import { common } from "./common";
import { domain } from "./domain";
import { sections } from "./sections";

const PHONE_FORMAT = "+7 9XX XXX-XX-XX";

export const api = {
  request: {
    invalid: "Неверные данные запроса",
    tooLarge: "Слишком большой запрос",
    unsupportedMedia: "Неподдерживаемый формат запроса",
    rateLimited: "Слишком много запросов, попробуйте позже",
    rejected: "Запрос отклонён",
    internal: "Внутренняя ошибка сервера",
    notFoundRoute: "Такого адреса в API нет",
    notFoundAddress: "Такого адреса нет",
    badCursor: "Неверная ссылка на страницу списка",
    fieldInvalid: "неверное значение",
    tooOften: "Слишком часто. Подождите минуту и попробуйте снова",
  },
  auth: {
    required: "Нужно войти",
    tokenExpired: "Токен устарел — обновите его",
    tokenInvalid: "Неверный токен входа",
    sessionRevoked: "Сессия завершена — войдите заново",
    sessionExpired: "Сессия истекла — войдите заново",
    refreshInvalid: "Войдите заново",
    refreshReused: "Сессия завершена из соображений безопасности — войдите заново",
    accountBlocked: "Вход для этого номера закрыт. Напишите в поддержку",
    phoneFormat: `Нужен мобильный номер вида ${PHONE_FORMAT}`,
    phoneRejected: "Этот номер не подходит. Проверьте его",
    phoneFieldHint: "нужен мобильный номер РФ",
    captchaRequired: "Подтвердите, что вы не робот",
    captchaFailed: "Проверка не пройдена, попробуйте ещё раз",
    tooOften: (sec: number) => `Слишком часто. Попробуйте через ${sec} с`,
    otpInvalid: "Запросите код заново",
    codeExpired: "Время вышло — запросите код заново",
    providerUnavailable: "Подтверждение сейчас недоступно. Попробуйте через минуту",
    codeRequired: "Введите код из SMS",
    codeInvalid: "Неверный код",
    attemptsExceeded: "Попытки закончились — запросите новый код",
    orgForbidden: "Вы не работаете в этом магазине",
    orgLeft: "Вы больше не работаете в этом магазине",
    orgBlocked:
      "Магазин заблокирован администрацией платформы. Выберите другой магазин или напишите в поддержку",
    orgPickInBusiness: "Магазин выбирают в бизнес-приложении",
    secondStepRequired: "Подтвердите вход кодом из приложения",
    secondStepUnavailable:
      "Второй шаг для этого номера не выпущен. Его выпускают командой на сервере",
    secondStepTooMany: (retrySec: number) =>
      `Слишком много неверных кодов. Попробуйте через ${Math.ceil(retrySec / 60)} мин`,
    secondStepRevoked: "Слишком много неверных кодов — сессия завершена. Войдите заново",
    secondStepLocked: `Слишком много неверных кодов за сутки. Вход в админку закрыт — код выпускают заново на сервере`,
    codeReused: "Этот код уже использован. Дождитесь следующего в приложении",
  },
  org: {
    required: "Сначала выберите магазин",
    registerInBusiness: "Магазин регистрируют в бизнес-кабинете",
    phoneInvalid: `Укажите мобильный номер: ${PHONE_FORMAT}`,
    tooManyPending: () =>
      `У вас уже ${count(REGISTRATION.maxPendingPerUser, "заявка", "заявки", "заявок")} на проверке. Дождитесь проверки или напишите в поддержку`,
    blockedOwner:
      "Ваш магазин заблокирован администрацией платформы — новую заявку подать нельзя. Напишите в поддержку",
    blockedInn: "Магазин с этим ИНН заблокирован администрацией платформы. Напишите в поддержку",
    readOnlyRejected: "Заявка магазина отклонена — менять данные нельзя, можно только смотреть",
    readOnlySuspended: "Магазин приостановлен — менять данные нельзя, можно только смотреть",
    cannotAddClients: "Магазин сейчас не может заводить клиентов",
    notFound: "Такого магазина нет",
  },
  admin: {
    forbidden: "Раздел — для администраторов платформы",
    reviewForbidden:
      "Решение не принято: нужен свежий второй шаг входа, и по своему магазину решает другой администратор",
    reviewConflict: "Статус магазина уже другой — обновите карточку",
    checkReason: "Проверьте причину",
  },
  persons: {
    phoneInvalid: `Нужен мобильный номер вида ${PHONE_FORMAT}`,
    lookupLimit: "Лимит поиска людей на сегодня исчерпан. Он обновится в полночь по Москве",
  },
  files: {
    notFound: "Файл не найден или ссылка устарела",
  },
  products: {
    notFound: "Такого товара нет",
    skuTaken: "Такой артикул уже есть у другого товара",
    skuTakenField: "артикул занят",
  },
  photos: {
    notFound: "Такого фото нет",
    notImage: "Это не фото. Подойдут JPEG, PNG или WebP",
    notImagePhone: "Это не фото. Сфотографируйте ещё раз",
    tooLarge: (maxMb: number) => `Фото слишком большое — не больше ${maxMb} МБ`,
    tooLargePhone: "Фото слишком большое",
    limitProduct: () =>
      `У товара уже ${PRODUCTS.photosPerProduct} фото. Удалите лишнее и добавьте снова`,
    limitProductPhone: () =>
      `Больше фото к этому товару добавить нельзя — уже ${PRODUCTS.photosPerProduct}`,
    limitProductShort: () =>
      `У товара уже ${PRODUCTS.photosPerProduct} фото — больше добавить нельзя`,
    limitLink: () => `С этой ссылки уже отправлено ${PRODUCTS.photoLinkUploads} фото`,
    orderMismatch: "Список фото изменился — обновите страницу",
    linkExpired: "Ссылка устарела. Отсканируйте QR-код на компьютере ещё раз",
  },
  tariffs: {
    notFound: "Таких условий рассрочки нет",
    invalid: "Проверьте условия рассрочки",
    tooMany: () => `Не больше ${TARIFFS.maxPerOrg} вариантов условий`,
    appliesToAll: "Эти условия — для всех товаров. Выберите «Только для выбранных товаров»",
    productsUnknown: "Часть товаров не нашли — обновите страницу",
  },
  imports: {
    notFound: "Такой загрузки нет",
    fileMissing: "Файл загрузки не найден — загрузите его снова",
    tooLarge: (maxMb: number) => `Файл больше ${maxMb} МБ. Разделите его на части`,
    tooManyRows: (rows: number, max: number) =>
      `В файле ${rows} строк, а за раз можно ${groupNumber(max).replace(" ", " ")}. Разделите файл на части`,
    mappingIncomplete: "Выберите колонку с названием и колонку с ценой",
    mappingRepeat: "Одно и то же поле выбрано у двух колонок",
    alreadyWritten: "Эта загрузка уже записана — загрузите файл снова",
    writtenOrRunning: "Эта загрузка уже записана или идёт прямо сейчас",
    continuedElsewhere: "Эту загрузку продолжили в другом окне",
    busy: "Сейчас идёт другая загрузка. Дождитесь, пока она закончится",
    alreadyUndone: "Эта загрузка уже отменена",
    undoExpired: () =>
      `Отменить загрузку можно в течение ${PRODUCTS.importUndoHours} часов после неё`,
  },
  /** Файлы Excel, которые отдаёт кабинет: образец, выгрузка, «что исправить». */
  excel: {
    sheetProducts: sections.products.title,
    sheetHowTo: "Как заполнить",
    templateFile: "Товары — образец.xlsx",
    exportFile: (day: string) => `Товары ${day}.xlsx`,
    errorsFile: (base: string) => `${base} — что исправить.xlsx`,
    fileFallback: "файл",
    columnFallback: (n: number) => `Колонка ${n}`,
    fixColumn: "Что исправить",
    required: "обязательно",
    optional: "можно оставить пустым",
    header: {
      title: common.fields.name,
      price: common.fields.price,
      sku: common.fields.sku,
      stock: common.fields.stock,
      installment: common.fields.installment,
      barcode: common.fields.barcode,
      description: common.fields.description,
      photos: common.fields.photos,
    },
    /** Значения ячеек; их же понимает разбор файла (values.ts). */
    stock: { in_stock: "в наличии", on_order: "под заказ", out: "нет" },
    yes: "да",
    no: "нет",
    formulaError: "#ОШИБКА",
    howTo: {
      title: "Как заполнить лист «Товары»",
      columns: ["Колонка", "Что писать", "Пример"],
      title_: "Обязательно. Как на ценнике: бренд, модель, память, цвет",
      titleExample: "Samsung Galaxy A55 8/256, синий",
      price: "Обязательно. Цена при оплате сразу, в рублях",
      sku: "Можно пусто — присвоим сами. По артикулу при следующей загрузке обновится тот же товар",
      stock: "«в наличии», «под заказ» или «нет». Пусто — в наличии",
      installment: "«да» или «нет». Пусто — да",
      barcode: "8–14 цифр с коробки. Сделайте колонку текстовой, чтобы Excel не испортил цифры",
      description: "Что важно покупателю",
      descriptionExample: "6,6 дюйма, 50 Мп",
      photos: () =>
        `Ссылки на фото из интернета через запятую, до ${PRODUCTS.photosPerProduct}. Первая — главная`,
      hintRow: "Вторую строку листа «Товары» (подсказки) можно не удалять — мы её пропустим.",
      noMarkup: "Наценку и сроки писать не нужно: они берутся из ваших условий рассрочки.",
    },
  },
  /** Разбор файла и строк загрузки: что не так и что исправить. */
  importRows: {
    group: {
      title_missing: "Нет названия. Впишите, как на ценнике: бренд, модель, цвет",
      title_long: () => `Название длиннее ${PRODUCTS.titleMax} символов. Сократите его`,
      price_missing: "Нет цены. Для нового товара нужна цена при оплате сразу",
      price_invalid: "Цена не прочиталась. Оставьте только число, например 45990",
      sku_long: () => `Артикул длиннее ${PRODUCTS.skuMax} символов. Сократите его`,
      sku_repeat: "Артикул повторяется в нескольких строках. Оставьте одну строку с этим артикулом",
      product_repeat: "Этот товар уже есть в файле выше (тот же штрихкод). Оставьте одну строку",
      barcode_invalid: "Штрихкод не прочитался: нужно от 8 до 14 цифр",
      stock_invalid: "Наличие не прочиталось: «в наличии», «под заказ» или «нет»",
      installment_invalid: "Рассрочка не прочиталась: «да» или «нет»",
      price_jump:
        "Цена изменится больше чем вдвое. Проверьте: возможно, указаны копейки или не та колонка. Загрузим, только если подтвердите",
      same_title:
        "Товар с таким же названием уже есть, а артикула в строке нет. Чтобы не было двойников, пропустим — или загрузите как новые",
      photo_link: "Часть ссылок на фото не подойдёт — эти фото не загрузятся",
      description_cut: () =>
        `Описание длиннее ${groupNumber(PRODUCTS.descriptionMax)} символов — обрежем`,
      restore: "Эти товары были в архиве — вернутся с новыми данными",
      groups: "Строки без цены и артикула похожи на названия групп — пропустим их",
      hidden_rows: "В файле есть скрытые строки — они тоже загрузятся",
    },
    skuRepeatRows: (sku: string, rows: string) =>
      `Артикул ${sku} повторяется в строках ${rows}. Оставьте одну строку`,
    productRepeatRow: (row: number) => `Этот товар уже есть в строке ${row}. Оставьте одну строку`,
    sameTitleSkip:
      "Товар с таким же названием уже есть. Без подтверждения пропустим, чтобы не было двойника",
    archivedRestore: "Товар был в архиве — вернётся",
    priceJump: (from: string, to: string) =>
      `Цена ${from} → ${to}: больше чем вдвое. Проверьте, не указаны ли копейки`,
    skuTakenDuringImport: "Такой артикул уже есть у другого товара — его завели, пока шла загрузка",
    price: {
      formulaError: "В ячейке ошибка формулы. Впишите цену числом, например 45990",
      tooManyDecimals:
        "В цене больше двух знаков после запятой. Оставьте рубли и копейки, например 45990,50",
      missing: "Нет цены. Впишите цену при оплате сразу, например 45990",
      ambiguous: (text: string) =>
        `Не понятно, сколько это: «${text}». Напишите цену без точек и запятых, например 45990`,
      unreadable: (text: string) =>
        `Не получилось прочитать цену «${text}». Оставьте только число, например 45990`,
      tooLow: "Цена меньше 1 ₽. Проверьте: впишите цену в рублях",
      tooHigh: "Цена больше 1 млрд ₽. Проверьте цену",
    },
    barcodeScientific:
      "Excel испортил штрихкод (4,6E+12). Сделайте колонку текстовой и загрузите снова",
    barcodeDigits: common.validation.barcode,
    stockValues: "Наличие — «в наличии», «под заказ» или «нет»",
    installmentValues: "Рассрочка — «да» или «нет»",
    photoLocalPath:
      "Это путь на вашем компьютере, а нужна ссылка из интернета. Фото с компьютера добавьте архивом или папкой после загрузки",
    photoNotLink: (text: string) => `Не ссылка: «${text}». Нужна ссылка вида https://…`,
    photoNeedLink: "Нужна ссылка вида https://…",
    photoLinkLong: "Ссылка на фото слишком длинная",
    photoTooMany: () =>
      `Больше ${PRODUCTS.photosPerProduct} фото — загрузим первые ${PRODUCTS.photosPerProduct}`,
    undone: domain.importJob.undone,
  },
  /** Файл таблицы не открылся. */
  sheet: {
    empty: "Файл пустой",
    tooLargeInside: "Файл слишком большой внутри. Сохраните таблицу заново и повторите",
    broken: "Файл повреждён: не получается открыть таблицу",
    cannotOpen:
      "Не получилось открыть файл. Сохраните его в Excel как «Книга Excel (.xlsx)» и повторите",
    noRows: "В файле нет ни одной заполненной строки",
    notTable: "Это не таблица. Подойдут файлы Excel (.xlsx, .xls), .ods или .csv",
  },
  /** Фото по ссылкам из файла. */
  photoFetch: {
    serverDown: (status: number) => `Сайт с фото не ответил (${status})`,
    notFound: "Фото по ссылке не найдено (404)",
    refused: (status: number) => `Сайт с фото отказал (${status})`,
    tooManyRedirects: "Слишком много переадресаций по ссылке",
    hostNotFound: "Сайт по ссылке не найден",
    internalNetwork: "Ссылка ведёт во внутреннюю сеть — такие адреса не открываем",
    notLink: "Это не ссылка",
    needHttps: "Нужна ссылка вида https://…",
    withLogin: "Ссылка с логином и паролем не подойдёт",
    oddPort: "Ссылка с необычным портом не подойдёт — нужна обычная ссылка на сайт",
    tooLarge: (maxMb: number) => `Фото по ссылке больше ${maxMb} МБ`,
    connectionLost: "Связь с сайтом прервалась",
    timeout: "Сайт с фото отвечает слишком долго",
    networkError: (code: string | undefined) => `Ссылка не открылась (${code ?? "сеть"})`,
    broken: "Фото по ссылке не открылось: файл повреждён или слишком большой",
    notImage: "По ссылке не фото. Подойдут JPEG, PNG или WebP",
    productGone: "Товара больше нет",
    limit: () => `У товара уже ${PRODUCTS.photosPerProduct} фото`,
    saveFailed: "Не получилось сохранить фото",
  },
} as const;
