// Витрина площадки в приложении покупателя (фаза 3, docs/07; первая итерация
// 11.11.2026): товары всех работающих магазинов, поиск, разделы, «от X ₽/мес».
// Заявок, переписки и избранного пока нет.
//
//   «Страница каталога — 30 товаров, а не 20»      → MARKETPLACE.pageSize
//   «Новый раздел „Авто“»                           → MARKETPLACE.sections + t.buyer.catalog.sections
//   «Холодильник попал не в тот раздел»             → слова раздела в MARKETPLACE.sections

export const MARKETPLACE = {
  /** Товаров на странице ленты (бесконечная прокрутка). */
  pageSize: 20,
  /** Больше за раз не отдаём, даже если попросили. */
  pageMax: 50,
  /** Длина строки поиска. */
  queryMax: 100,
  /** Поиск уходит на сервер, когда человек перестал печатать на столько, мс. */
  searchDelayMs: 350,
  /**
   * Разделы ленты — по словам в названии товара (категорию магазины пока не
   * выбирают, D-053). Раздел товара — первый подошедший по порядку: «Тумба под
   * телевизор» — мебель, а не ТВ. Регулярные выражения PostgreSQL (база
   * фильтрует, app_catalog_section, 0050) по названию в нижнем регистре.
   */
  sections: [
    {
      key: "furniture",
      pattern:
        "диван|кресл|кроват|шкаф|комод|тумб|матрас|(^|[^а-яё])стул|(^|[^а-яё])стол|кухн|спальн|гарнитур|ков[её]р|мебел|обеденн",
    },
    {
      key: "phones",
      pattern:
        "смартфон|телефон|iphone|galaxy|redmi|poco|honor|realme|планшет|ipad|наушник|airpods|(^|[^а-яё])часы|watch",
    },
    {
      key: "electronics",
      pattern:
        "телевиз|(^|[^a-z])tv([^a-z]|$)|ноутбук|macbook|моноблок|компьютер|монитор|playstation|приставк|hdmi|колонк|фотоаппарат",
    },
    {
      key: "appliances",
      pattern:
        "холодильн|стиральн|сплит|кондиционер|микроволн|пылесос|плит[аыу]|водонагрев|блендер|чайник|утюг|швейн|посуд|духов|морозильн|мультиварк|кофемашин",
    },
  ],
  /** Порядок ленты: новые сверху, дешевле, дороже. */
  sorts: ["new", "price_asc", "price_desc"],
  /** Фото в карточке ленты — листать, не открывая товар. */
  cardPhotos: 4,
  /** В карточке товара — первые характеристики, остальные — «Все характеристики». */
  attributesPreview: 5,
  /** Описание свёрнуто до строк — дальше «Читать полностью». */
  descriptionLines: 5,
  /** «Похожие» в карточке товара. */
  similarCount: 10,
} as const;

export type MarketplaceSection = (typeof MARKETPLACE.sections)[number]["key"];
export type MarketplaceSort = (typeof MARKETPLACE.sorts)[number];

export const MARKETPLACE_SECTIONS = MARKETPLACE.sections.map((s) => s.key) as [
  MarketplaceSection,
  ...MarketplaceSection[],
];

/** Раздел товара по названию — тот же порядок и слова, что у базы (для тестов и экранов). */
export function marketplaceSectionOf(title: string): MarketplaceSection | null {
  const lower = title.toLowerCase();
  return MARKETPLACE.sections.find((s) => new RegExp(s.pattern).test(lower))?.key ?? null;
}
