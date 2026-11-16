// Тексты: clientImport — перенос клиентов и рассрочек из тетради (Excel) в
// кабинет (E2.5, D-121): образец, колонки, проверка, загрузка, отчёт и
// замечания по строкам. Кто может загружать — матрица прав (@rasrochka/rules).
import { groupNumber, plural } from "../format";

const rowsWord = (n: number) => plural(n, "строка", "строки", "строк");
const clientsWord = (n: number) => plural(n, "покупатель", "покупателя", "покупателей");
const installmentsWord = (n: number) => plural(n, "рассрочка", "рассрочки", "рассрочек");
const rub = (kop: number) => `${groupNumber(Math.round(kop / 100))} ₽`;

/** Поля строки — подписи для шага «Колонки», заголовки образца и отчёта. */
const field = {
  fullName: "ФИО",
  lastName: "Фамилия",
  firstName: "Имя",
  middleName: "Отчество",
  phone: "Телефон",
  passport: "Паспорт",
  birthDate: "Дата рождения",
  product: "Товар",
  cashPrice: "Цена товара",
  totalPrice: "Сумма в рассрочку",
  down: "Взнос",
  termMonths: "Срок, мес.",
  monthly: "Платёж в месяц",
  startDate: "Дата договора",
  firstDue: "Первый платёж",
  paid: "Оплачено",
  remaining: "Остаток",
  lastPaidOn: "Последняя оплата",
  number: "№ договора",
} as const;

export const clientImport = {
  title: "Перенос из тетради",
  lead: "Покупатели и рассрочки из Excel — за один раз.",
  entry: "Загрузить из Excel",
  field,
  skip: "Не загружать",
  readOnly: {
    title: "Магазин только для просмотра",
    text: "Пока магазин отклонён или приостановлен, загрузить файл нельзя.",
  },
  ownerOnly: {
    title: "Перенос — у владельца",
    text: "Загружать покупателей файлом может только владелец магазина.",
  },
  file: {
    pick: "Выбрать файл",
    hint: (mb: number) => `Excel или CSV, до ${mb} МБ`,
    template: "Скачать образец",
    templateName: "Образец — покупатели и рассрочки.xlsx",
    checking: "Проверяем файл…",
  },
  columns: {
    title: "Что в какой колонке",
    text: "Мы узнали колонки сами — поправьте, если ошиблись.",
    needed: "Нужны хотя бы ФИО и телефон.",
    recheck: "Проверить снова",
  },
  check: {
    title: "Проверка",
    ready: "Загрузятся",
    errors: "С ошибками",
    existing: "Уже загружены",
    contracts: "Из них с рассрочкой",
    allExisting: "Все строки этого файла уже загружены.",
    nothing: "В файле нет строк, которые можно загрузить.",
    run: (n: number) => `Загрузить ${groupNumber(n)} ${rowsWord(n)}`,
    running: "Загружаем…",
    notInHistory:
      "Рассрочки из тетради не идут в общую историю и рейтинг покупателя — он их не подтверждал.",
    passportAsk: "Кому вписан паспорт, тот увидит в приложении вопрос «Это вы дали?».",
    rowsTitle: "Что исправить",
    row: (n: number) => `Строка ${n}`,
    moreRows: (n: number) => `и ещё ${groupNumber(n)} ${rowsWord(n)} — в файле ошибок`,
    errorsFile: "Скачать строки с ошибками",
    errorsFileName: "Строки с ошибками.csv",
    errorsColumn: "Что исправить",
    another: "Другой файл",
  },
  done: {
    title: "Готово",
    clients: (n: number) => `${groupNumber(n)} ${clientsWord(n)}`,
    installments: (n: number) => `${groupNumber(n)} ${installmentsWord(n)}`,
    added: "Добавлено",
    linked: "Уже были на платформе — добавлены по паспорту",
    already: "Уже были",
    errors: "Не загрузились",
    toClients: "К покупателям",
    toContracts: "К рассрочкам",
  },
  recent: {
    title: "Прошлые загрузки",
    running: "Идёт загрузка",
    failed: "Прервалась",
    summary: (clients: number, installments: number) =>
      `${groupNumber(clients)} ${clientsWord(clients)}, ${groupNumber(installments)} ${installmentsWord(installments)}`,
  },
  /** Метка рассрочки в списке и карточке (D-121). */
  badge: "Из тетради",
  badgeHint: "Перенесена из тетради — в историю и рейтинг не идёт",
  /** Строка оплаты до переноса в карточке договора. */
  paymentComment: "Оплаты до переноса",
  /** № договора из тетради — в заметку договора. */
  numberNote: (n: string) => `№ в тетради: ${n}`,

  /** Образец xlsx: подсказки и лист «Как заполнить». */
  template: {
    sheet: "Покупатели",
    howToSheet: "Как заполнить",
    required: "обязательно",
    optional: "можно пусто",
    ifInstallment: "для рассрочки",
    howTo: [
      "Одна строка — один покупатель и одна его рассрочка. Без рассрочки — оставьте её колонки пустыми.",
      "Телефон — мобильный: 8 928 123-45-67 или +7 928 1234567.",
      "Суммы — в рублях: 45 990 или 45990,00.",
      "Даты — 13.11.2026.",
      "«Оплачено» — сколько внесено после взноса. Можно вместо него указать «Остаток».",
      "Паспорт — серия и номер: 2615 123456. Человек увидит в приложении вопрос, давал ли он паспорт.",
      "Повторная загрузка того же файла ничего не задвоит.",
    ],
    example: {
      fullName: "Евлоев Магомед Ахметович",
      phone: "8 928 123-45-67",
      passport: "2615 123456",
      birthDate: "14.03.1990",
      product: "Холодильник Атлант",
      cashPrice: "36000",
      totalPrice: "42000",
      down: "6000",
      termMonths: "6",
      monthly: "6000",
      startDate: "05.09.2026",
      firstDue: "05.10.2026",
      paid: "12000",
      remaining: "24000",
      lastPaidOn: "05.11.2026",
      number: "17",
    },
  },

  /** Замечания по строкам: что не так и что сделать. */
  issue: {
    nameMissing: "Нет ФИО — впишите фамилию и имя.",
    nameShort: "Нужны фамилия и имя через пробел.",
    nameLong: "ФИО слишком длинное.",
    phoneMissing: "Нет телефона.",
    phoneBad: (text: string) => `Телефон «${text}» — нужен мобильный: 8 928 123-45-67.`,
    passportBad: "Паспорт — 10 цифр: серия и номер.",
    dateBad: (text: string) => `Дата «${text}» не читается — пишите 13.11.2026.`,
    birthBad: "Дата рождения в будущем или раньше 1900 года.",
    moneyBad: (text: string) => `Сумма «${text}» не читается — пишите 45 990.`,
    moneyNegative: "Сумма не может быть меньше нуля.",
    termBad: "Срок — целое число месяцев от 1 до 60.",
    contractIncomplete: (fields: string) => `Для рассрочки не хватает: ${fields}.`,
    downTooBig: "Взнос не меньше суммы — рассрочки нет.",
    cashTooBig: "Цена товара больше суммы в рассрочку.",
    monthlyMismatch: (monthly: number, rest: number, n: number) =>
      `${n} × ${rub(monthly)} не сходится с суммой к выплате ${rub(rest)}.`,
    remainingMismatch: (expected: number) =>
      `Остаток не сходится: по сумме, взносу и оплатам выходит ${rub(expected)}.`,
    paidTooBig: "Оплачено больше суммы к выплате.",
    startAfterFirst: "Дата договора позже первого платежа.",
    futureDate: "Дата оплаты или договора — в будущем.",
    dayMoved: (day: number) => `День платежа ${day}-е — ставим 28-е.`,
    productBad: "Название товара — до 200 знаков.",
    forbiddenGoods: "Этот товар нельзя в рассрочку (золото, валюта, деньги).",
    numberLong: "№ договора — до 40 знаков.",
    samePhoneOtherName: (row: number) =>
      `Тот же телефон в строке ${row} — у другого человека (другие фамилия или имя).`,
    samePassportOther: (row: number) => `Тот же паспорт в строке ${row} — у другого человека.`,
    duplicateRow: (row: number) => `Повтор строки ${row}.`,
    existing: "Уже загружена раньше — пропустим.",
    clientOtherName: (name: string) => `Этот телефон уже у вашего покупателя ${name}.`,
    passportNotAdded: "Покупатель уже есть — паспорт в его карточку не добавим.",
    phoneTaken: "Номер уже у человека на платформе — укажите его паспорт.",
    linkMismatch: "Паспорт и фамилия не совпали с записью на платформе.",
    limit: "Лимит на сегодня исчерпан — загрузите этот файл завтра, загруженное не задвоится.",
    failed: "Строку не удалось записать — проверьте суммы и даты.",
    lastPaidBefore: "Последняя оплата раньше даты договора.",
    firstDueFar: "Первый платёж слишком далеко — проверьте год.",
    phoneOtherClient: "Этот телефон уже у вашего покупателя с другими фамилией или именем.",
    passportOtherClient: "У вашего покупателя с этим телефоном другой паспорт.",
  },
  /** Ответы API. */
  api: {
    tooLarge: (mb: number) => `Файл больше ${mb} МБ — разделите его на части.`,
    tooManyRows: (n: number, max: number) =>
      `В файле ${groupNumber(n)} ${rowsWord(n)} — за раз можно до ${groupNumber(max)}. Разделите файл.`,
    needsMapping: "Укажите, в какой колонке ФИО и телефон.",
    running: "Загрузка уже идёт — дождитесь её конца.",
    vault: "Паспорта сейчас не принимаем — попробуйте позже или уберите колонку «Паспорт».",
  },
} as const;
