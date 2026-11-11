// Тексты: «Варианты рассрочки» (до 11.11.2026 — «Условия рассрочки») — список,
// редактор, варианты только для выбранных товаров.
// Наценка — «₽ с каждых 100 ₽» (D-054), без запрещённых слов.
import { plural } from "../format";
import { common } from "./common";
import { domain } from "./domain";

const per100 = "₽ с каждых 100 ₽";
const rubOnly = "В рублях, только цифры";
/** «до 60 месяцев» — родительный падеж после «до». */
const monthsGenitive = (n: number) => `${n} ${plural(n, "месяца", "месяцев", "месяцев")}`;

export const tariffs = {
  /** «месяц», «месяца», «месяцев» — слово после числа. */
  monthWord: (n: number) => plural(n, "месяц", "месяца", "месяцев"),
  /** «6 мес» */
  monthsShort: (n: number) => `${n} мес`,
  per100,
  list: {
    create: "Создать вариант",
    emptyText:
      "Задайте сроки и наценку один раз — платёж в месяц для любого товара посчитается сам. Мы уже заполнили обычный вариант, останется проверить.",
    off: "Выключен",
    /** «Для выбранных: 5 товаров» */
    forSelected: (products: string) => `Для выбранных: ${products}`,
    add: "Добавить вариант",
    zeroDown: "можно без взноса",
    /** «взнос от 20 ₽ с каждых 100 ₽» */
    downFrom: (down: string) => `взнос от ${down} ${per100}`,
    /** «Сроки: 3, 6, 10 и 12 мес · взнос от …» */
    summary: (terms: string, down: string) => `Сроки: ${terms} мес · ${down}`,
    exampleNotFit: (price: string) => `Товар за ${price} под этот вариант не подходит по цене`,
    /** «Товар за 45 990 ₽ — от 4 000 ₽ в месяц на 12 месяцев при взносе 9 198 ₽, наценка 11 038 ₽» */
    example: (p: {
      price: string;
      monthly: string;
      term: number;
      months: string;
      down: string;
      markup: string;
    }) =>
      `Товар за ${p.price} — от ${p.monthly} в месяц на ${p.term} ${p.months} при взносе ${p.down}, наценка ${p.markup}`,
    /**
     * Редизайн 10.11.2026 (§5.1 «Варианты рассрочки»): сроки — чипами, пример —
     * одной цифрой «от 4 300 ₽/мес»; полный пример (взнос, наценка) — подсказкой
     * и для диктора.
     */
    termChip: (n: number) => `${n} мес`,
    /**
     * Новый вид (11.11.2026): цена-пример сверху пересчитывает все карточки, в
     * карточке — плитка на каждый срок: платёж в месяц и наценка.
     */
    lead: "Клиент выбирает срок — платёж в месяц считается сам",
    examplePrice: "Посчитать для товара за",
    examplePriceHint: "Меняйте цену — карточки пересчитаются",
    forAll: "Для всех товаров",
    /** «Взнос от 9 198 ₽» */
    downShort: (down: string) => `Взнос от ${down}`,
    zeroDownShort: "Можно без взноса",
    /** Плитка срока: «8 300 ₽» в месяц и «+3 210 ₽» наценка. */
    tileMarkup: (markup: string) => `+${markup}`,
    tileSpoken: (term: number, monthly: string, markup: string) =>
      `${term} мес: ${monthly} в месяц, наценка ${markup}`,
    tileNotFit: "не подходит",
    tileNotFitSpoken: (term: number) => `${term} мес: по этой цене нельзя`,
    /** Метка плитки с самым лёгким платежом. */
    lightest: "легче всего",
    addTitle: "Новый вариант",
    addHint: "Сроки, наценка и взнос",
    termsLegend: "Сроки",
    monthlyFrom: (monthly: string) => `от ${monthly}/мес`,
    exampleShort: (price: string, term: number) => `товар за ${price}, ${term} мес`,
  },
  form: {
    presetName: "Основной",
    per100Hint: "Только цифры, например 18 или 18,5",
    coefHint: "Только цифры, например 1,18",
    rubHint: rubOnly,
    markupRequired: "Укажите наценку",
    coefMin: "Коэффициент — не меньше 1, например 1,18",
    rangeFrom: `Цена «от» — ${rubOnly}`,
    rangeTo: `Цена «до» — ${rubOnly}`,
    /** «Наценка за 6 мес. — В рублях, только цифры» */
    rangeAmount: (term: number) => `Наценка за ${term} мес. — ${rubOnly}`,
    nameRequired: "Назовите вариант — клиент увидит это название",
    downMinHint: "Только цифры, например 20",
    downMaxHint: "Только цифры, например 80",
    nameHelp: "Название — до 60 букв и цифр, без служебных символов",
    /** «Выберите сроки от 3 до 60 месяцев» */
    termsHelp: (min: number, max: number) => `Выберите сроки от ${min} до ${monthsGenitive(max)}`,
    markupHelp: "Проверьте наценку",
    paymentRoundHelp: "Выберите, до скольких рублей округлять платёж",
    saveFailed: "Не удалось сохранить вариант. Проверьте его и повторите",
    checkValue: "Проверьте значение",
  },
  editor: {
    leaveConfirm: common.form.leaveUnsaved,
    newTitle: "Новый вариант",
    mode: {
      table: { title: "Своя наценка на каждый срок", hint: "Так считают чаще всего" },
      per_month: {
        title: "Одинаковая наценка за каждый месяц",
        hint: "Срок дольше — наценка больше",
      },
      linear: {
        title: "Наценка сразу и ещё за каждый месяц",
        hint: "Например, 9 ₽ и по 3 ₽ за месяц",
      },
      price_ranges: {
        title: "Сумма в рублях по цене товара",
        hint: "Например, до 20 000 ₽ — плюс 3 000 ₽ за 4 месяца",
      },
    },
    name: {
      label: "Как назвать этот вариант",
      hint: "Клиент увидит это название, например «Основной» или «Без первого взноса»",
    },
    appliesTo: {
      title: "Для каких товаров",
      all: "Для всех товаров",
      selected: "Только для выбранных",
      loadFailed: "Список товаров не загрузился.",
      loading: "Загружаем выбранные товары…",
      required: "Выберите хотя бы один товар",
      allText:
        "Подходит всем товарам, цена которых в границах этого варианта, — кроме товаров, у которых есть свой вариант.",
    },
    markup: {
      title: "Сроки и наценка",
      text: "Сколько рублей вы добавляете к каждым 100 ₽, которые клиент выплачивает частями. Клиент увидит только сумму в рублях.",
      /** «Меньше 3 месяцев нельзя — так требуют правила площадки.» */
      termMin: (min: number) =>
        `Меньше ${monthsGenitive(min)} нельзя — так требуют правила площадки.`,
      termsLegend: "На какие сроки",
      coefSuffix: "к сумме частями",
      /** «+6 478 ₽ к товару за 45 990 ₽» */
      forProduct: (markup: string, price: string) => `+${markup} к товару за ${price}`,
      perMonth: "За каждый месяц",
      linearBase: "Сразу",
      linearPerMonth: "И за каждый месяц",
      rangeFrom: "Цена от",
      to: "до",
      /** «Удалить цены от 1 000 до 20 000» */
      removeRange: (from: string, to: string) => `Удалить цены от ${from} до ${to}`,
      addRange: "Добавить цены",
    },
    down: {
      min: "Не меньше",
      max: "Не больше",
      zeroAllowed: "Можно без первого взноса",
      /** «Для товара за 45 990 ₽ — взнос от 9 198 ₽ до 36 792 ₽.» */
      hint: (price: string, min: string, max: string) =>
        `Для товара за ${price} — взнос от ${min} до ${max}.`,
    },
    round: {
      title: "Круглый платёж",
      label: "Округлять платёж",
      /** «до 50 ₽» — сумма уже с ₽ (formatRub). */
      option: (price: string) => `до ${price}`,
      /** «Все платежи по 4 000 ₽.» */
      equal: (regular: string) => `Все платежи по ${regular}.`,
      lastSmaller: (regular: string, last: string) =>
        `Удобно для наличных: платёж ${regular}, а последний — меньше, ${last}. Клиент не платит лишнего.`,
    },
    checkFields: common.form.checkFields,
    onlyNew: "Изменения — только для новых рассрочек. Подписанные договоры не меняются.",
    saving: common.form.saving,
    readOnly: "Магазин только для просмотра — сохранить нельзя",
    advanced: {
      summary: "Другой способ расчёта и дополнительные настройки",
      modeLegend: "Как считать наценку",
      coefInput: "Вводить коэффициентом: ×1,18 вместо «+18 ₽ с каждых 100 ₽»",
      baseLegend: "От чего считать наценку",
      baseFinanced: "От суммы, которую клиент выплачивает частями (обычно)",
      basePrice: "От всей цены товара",
      priceFrom: "Цена товара от",
      minMarkup: "Наценка не меньше",
      minMarkupHint: "0 — без нижней границы",
      equalPayments: "Все платежи одинаковые (последний не меньше)",
      guarantors: "Сколько нужно поручителей",
      noGuarantors: "Не нужны",
      graceDays: "Через сколько дней платёж считается просроченным",
      immediately: "Сразу",
      allocationFromEnd:
        "Если клиент принёс больше очередного платежа — лишнее гасит платежи с конца графика: платить так же каждый месяц, закончит раньше",
      active: "Вариант включён — его можно выбрать при оформлении",
    },
    preview: {
      title: "Как увидит клиент",
      price: domain.installment.price,
      priceRequired: "Введите цену",
      down: "Взнос",
      /** «Пусто — наименьший: 9 198 ₽» */
      downEmpty: (min: string) => `Пусто — наименьший: ${min}`,
      numberOnly: "Только цифры, например 10 000",
      /** «Товар за 45 990 ₽ на 6 месяцев» */
      product: (price: string, term: number, months: string) =>
        `Товар за ${price} на ${term} ${months}`,
      /** «в месяц · 6 платежей по 8 000 ₽» */
      perMonth: (payments: string) => `в месяц · ${payments}`,
      /** «6 платежей по 8 000 ₽» */
      paymentsEqual: (n: number, _word: string, regular: string) =>
        domain.installment.paymentsPhrase(n, regular, regular),
      paymentsLast: (n: number, _word: string, regular: string, last: string) =>
        domain.installment.paymentsPhrase(n, regular, last),
      priceCol: common.fields.price,
      markupCol: domain.installment.markup,
      total: domain.installment.total,
      fillFirst: "Заполните сроки и наценку — здесь появится пример.",
      cannotCount: "По этой цене посчитать нельзя.",
      tableCaption: domain.installment.byTermCaption,
      termCol: domain.installment.term,
      monthlyCol: domain.installment.monthlyShort,
      /** «Пример: 8 000 ₽ в месяц на 6 месяцев, наценка 2 010 ₽» */
      compact: (monthly: string, term: number, months: string, markup: string) =>
        `Пример: ${monthly} в месяц на ${term} ${months}, наценка ${markup}`,
    },
  },
  products: {
    typeMore: "Введите ещё хотя бы одну букву или цифру.",
    searchFailed: "Поиск не сработал",
    allChosen: "Найденные товары уже в списке.",
    notFound: "Не нашли — проверьте название или артикул.",
    found: common.productSearch.found,
    addSr: "— добавить",
    lead: "У выбранных товаров будет только этот вариант — общие к ним не применяются. Удобно для группы товаров: например, мебели со своими сроками.",
    searchLabel: "Найти товар, чтобы добавить",
    searchPlaceholder: common.productSearch.placeholder,
    noneChosen: "Товары ещё не выбраны",
    /** «Выбрано товаров: 3» */
    chosenCount: (n: number) => `Выбрано товаров: ${n}`,
    chosen: "Выбранные товары",
    outsidePrice: "Цена вне границ этого варианта — рассрочки у товара не будет",
    /** «Убрать «Диван»» */
    remove: (title: string) => `Убрать «${title}»`,
  },
} as const;
