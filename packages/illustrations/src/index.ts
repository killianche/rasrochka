// Иллюстрации «Рисунок» (ink) — одно место на веб и приложения. Выбор владельца
// 12.11.2026 (дизайн-студия: «Премиум» + «Рисунок», docs/prototype/studio/core/ill.js)
// вместо объёмных Fluent 3D (циклы 12–14). Рисунок — вектор: тонкий графитовый контур,
// одна заливка фирменным сине-голубым и мягкая подложка; цвета — из токенов темы, поэтому
// в «Небе» и «Тетради» (D-104) рисунок свой. Только предметы: без людей, лиц, рук и
// животных; без копилки, бокалов, костей, карт и всего, что намекает на кредит.
//
// Картинка декоративная: смысл несёт текст рядом, диктор её пропускает. Не на денежных
// экранах рабочего потока: не мешает принять платёж и не отодвигает главную сумму.
//
// Добавили рисунок — имя здесь, фигуры в drawings.ts, строка в ILLUSTRATIONS; тест сверяет
// одно с другим и что фигуры не выходят за поле. Рисуют: приложения — ui-native
// `Illustration` (react-native-svg), веб — apps/web `Illustration` (svg); оба берут слои
// из inkLayers (ink.ts).

export const ILLUSTRATION_NAMES = [
  "check",
  "contract",
  "box",
  "receipt",
  "shield",
  "bags",
  "calendar",
  "phone",
  "laptop",
  "tv",
  "couch",
  "bed",
  "headphones",
  "watch",
  "camera",
  "gamepad",
  "car",
  "store",
  "abacus",
  "label",
  "lock",
  "wallet",
  "gift",
  "offline",
  "search",
] as const;
export type IllustrationName = (typeof ILLUSTRATION_NAMES)[number];

export interface Illustration {
  /** Что нарисовано. */
  what: string;
  /** Где используется — веб и приложения. */
  usedIn: readonly string[];
}

export const ILLUSTRATIONS: Record<IllustrationName, Illustration> = {
  check: {
    what: "галочка с лучами",
    usedIn: [
      "Экран успеха по умолчанию (веб SuccessScreen, кит SuccessScreen)",
      "Рассрочка подтверждена — приложение покупателя",
    ],
  },
  contract: {
    what: "листы договора с подписью",
    usedIn: [
      "Договор оформлен — экран успеха после подписи (кабинет)",
      "Договоров пока нет — «Договоры» и карточка клиента (кабинет)",
    ],
  },
  box: {
    what: "открытая коробка",
    usedIn: [
      "Рассрочек пока нет — главная покупателя",
      "Товаров пока нет — «Товары» кабинета, витрина магазина в приложении",
      "Вид товара не узнан (goodsArt)",
    ],
  },
  receipt: {
    what: "чек с галочкой",
    usedIn: [
      "Платёж принят — экран успеха (кабинет и приложение магазина)",
      "Платежей нет — «Платежи» покупателя",
    ],
  },
  shield: { what: "щит с галочкой", usedIn: ["Галерея кита /dev/ui (цена не растёт)"] },
  bags: {
    what: "пакеты покупок",
    usedIn: ["Товаров на витрине пока нет — каталог покупателя"],
  },
  calendar: {
    what: "календарь с оплаченными месяцами",
    usedIn: [
      "Платежей сегодня нет — «Сегодня» и «Касса» за день без платежей",
      "Прогноз: за период пусто",
    ],
  },
  phone: { what: "смартфон", usedIn: ["Вид товара (goodsArt)"] },
  laptop: { what: "ноутбук", usedIn: ["Вид товара (goodsArt)"] },
  tv: { what: "телевизор с месяцами на экране", usedIn: ["Вид товара (goodsArt)"] },
  couch: { what: "диван с подушкой", usedIn: ["Вид товара (goodsArt)"] },
  bed: { what: "кровать", usedIn: ["Вид товара (goodsArt)"] },
  headphones: { what: "наушники", usedIn: ["Вид товара (goodsArt)"] },
  watch: { what: "часы", usedIn: ["Вид товара (goodsArt)"] },
  camera: { what: "фотоаппарат", usedIn: ["Вид товара (goodsArt)"] },
  gamepad: { what: "игровой джойстик", usedIn: ["Вид товара (goodsArt)"] },
  car: { what: "автомобиль", usedIn: ["Вид товара (goodsArt)"] },
  store: {
    what: "магазин с навесом",
    usedIn: ["Вход в кабинет и приложение магазина", "Магазинов нет — админка"],
  },
  abacus: { what: "счёты", usedIn: ["Калькулятор: условий рассрочки ещё нет (кабинет)"] },
  label: { what: "ценник", usedIn: ["Условий рассрочки пока нет — «Условия» кабинета"] },
  lock: {
    what: "замок",
    usedIn: [
      "Подтверждение личности покупателя",
      "Нет доступа — кабинет (импорт, фото, новый клиент)",
    ],
  },
  wallet: { what: "кошелёк", usedIn: ["Первый вход покупателя"] },
  gift: { what: "подарок", usedIn: ["Долг закрыт: последний платёж принят (кабинет)"] },
  offline: {
    what: "облако зачёркнуто",
    usedIn: ["Не загрузилось / нет связи — ErrorState приложений и кабинета"],
  },
  search: {
    what: "лупа",
    usedIn: [
      "Ничего не нашли — поиск и фильтры витрины покупателя, поиск в приложении магазина",
      "Никого не нашли — поиск людей в админке",
    ],
  },
};

export {
  DRAWINGS,
  type InkGeometry,
  type InkRole,
  type InkShape,
} from "./drawings";
export {
  INK,
  INK_CSS,
  type InkLayer,
  type InkMaterialColors,
  type InkPaint,
  type InkThemeColors,
  inkLayers,
  inkPalette,
  inkPaletteOnMaterial,
  mixColor,
} from "./ink";

/**
 * Вид товара по названию — для договора и товара без фото. Слова — частые в
 * магазинах Ингушетии; не нашли — коробка-покупка. Порядок важен: «часы
 * Apple Watch» раньше телефона, «телевизор Samsung» раньше «Samsung Galaxy».
 */
/** Слово целиком: \b в JS не видит кириллицу, границы — по буквам Юникода. */
const word = (w: string) => `(?<!\\p{L})(?:${w})(?!\\p{L})`;
const re = (...parts: string[]) => new RegExp(parts.join("|"), "iu");

const GOODS_ART: readonly (readonly [RegExp, IllustrationName])[] = [
  [re(word("watch|часы"), "смарт-?часы"), "watch"],
  [re("телевиз", word("tv|тв|qled|oled")), "tv"],
  [
    re("ноутбук", "laptop", "macbook", "notebook", "моноблок", "imac", word("пк|компьютер")),
    "laptop",
  ],
  [re("наушник", "airpods", "колонк", word("jbl|buds")), "headphones"],
  [re("фотоаппарат", "фотокамер", "видеокамер", "gopro", word("canon|nikon")), "camera"],
  [re("playstation", "xbox", "nintendo", "приставк", "джойстик", word("ps4|ps5")), "gamepad"],
  [
    re(
      "iphone",
      "айфон",
      "смартфон",
      "телефон",
      "galaxy",
      "redmi",
      "xiaomi",
      "ipad",
      "планшет",
      word("poco|honor|realme|pixel"),
    ),
    "phone",
  ],
  [re("кроват", "матрас", "спальн"), "bed"],
  [
    re(
      "диван",
      "кресл",
      "мебел",
      "шкаф",
      "комод",
      "тумб",
      "кухонный гарнитур",
      word("стол|стул|стулья"),
    ),
    "couch",
  ],
  [re("автомобил", "шины", word("авто|лада|lada|приора")), "car"],
];

export function goodsArt(title: string | null | undefined): IllustrationName {
  if (!title) return "box";
  for (const [re, art] of GOODS_ART) if (re.test(title)) return art;
  return "box";
}
