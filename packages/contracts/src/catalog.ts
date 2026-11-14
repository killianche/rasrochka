// Витрина площадки для покупателя (фаза 3, docs/07; первая итерация
// 11.11.2026): /v1/buyer/catalog. Товары всех работающих магазинов — только
// публичные поля: ни артикула, ни штрихкода, ни служебного. «от X ₽/мес»
// считает сервер ядром (lowestMonthly) по условиям магазина — сами условия
// покупателю не уходят. Цены — копейки.
import { MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

/** «Да» в строке запроса: ?inStock=true; нет или false — фильтра нет. */
const flag = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => value === "true");

const kop = z.coerce.number().int().min(0).max(100_000_000_000);

const attrText = z
  .string()
  .trim()
  .min(1)
  .max(MARKETPLACE.attrTextMax)
  .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars });

/** Выбранные характеристики раздела (D-114): имя → значения. */
export const catalogAttrsSchema = z
  .record(attrText, z.array(attrText).min(1).max(MARKETPLACE.attrValuesMax))
  .refine(
    (value) => {
      const keys = Object.keys(value).map((k) => k.trim().toLocaleLowerCase("ru"));
      // «Бренд» и «бренд» — одна характеристика: в ленте было бы «и» вместо «или».
      return keys.length <= MARKETPLACE.attrFiltersMax && new Set(keys).size === keys.length;
    },
    { message: t.api.request.badAttrs },
  );
export type CatalogAttrs = z.infer<typeof catalogAttrsSchema>;

/**
 * В строке запроса — JSON: ?attrs={"Бренд":["LG"],"Система разморозки":["No Frost"]}.
 * Не JSON или не та форма — 400.
 */
const attrsParam = z
  .string()
  .max(MARKETPLACE.attrFiltersMax * MARKETPLACE.attrValuesMax * (MARKETPLACE.attrTextMax + 8))
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: t.api.request.badAttrs });
      return z.NEVER;
    }
  })
  .pipe(catalogAttrsSchema);

/** Фильтры ленты кроме поиска и раздела — общие у ленты и счётчиков. */
const catalogFilterFields = {
  /** Только товары этого магазина (витрина магазина, фильтр «Магазины»). */
  store: z.uuid().optional(),
  /** Цена от и до включительно, копейки. */
  priceFrom: kop.optional(),
  priceTo: kop.optional(),
  /** Только «в наличии» (без «под заказ»). */
  inStock: flag,
  /** Только товары, где по условиям магазина можно без первого взноса. */
  zeroDown: flag,
  /**
   * Только товары, где среди условий магазина есть без поручителя (D-125);
   * вместе с zeroDown — одно условие под оба.
   */
  noGuarantor: flag,
  /** Только магазины этого города (cities, город магазина — D-125). */
  city: z.coerce.number().int().positive().max(32_767).optional(),
  /** И товары без рассрочки («Только оплата сразу», D-055) — только вместе со store. */
  cashToo: flag,
  /**
   * Характеристики раздела (D-114), JSON {"имя": ["значение", …]}: значения
   * одной — «или», разных — «и»; действуют только фильтры выбранного раздела.
   */
  attrs: attrsParam.optional(),
};

const catalogQueryObject = z.object({
  q: z
    .string()
    .trim()
    .max(MARKETPLACE.queryMax)
    .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars })
    .optional(),
  /** Раздел дерева (D-110): товары его и всех его потомков. */
  category: z.coerce.number().int().positive().max(2_147_483_647).optional(),
  ...catalogFilterFields,
  sort: z.enum(MARKETPLACE.sorts).default("new"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MARKETPLACE.pageMax).default(MARKETPLACE.pageSize),
});

/** «Цена от» не больше «до» — иначе 400, а не молча пусто. */
const priceOrder = <T extends { priceFrom?: number | undefined; priceTo?: number | undefined }>(
  v: T,
) => v.priceFrom === undefined || v.priceTo === undefined || v.priceFrom <= v.priceTo;
const priceOrderError = { message: t.buyer.catalog.filters.priceOrder, path: ["priceTo"] };

export const catalogQuerySchema = catalogQueryObject.refine(priceOrder, priceOrderError);

/** «от X ₽/мес»: наименьший платёж при минимальном взносе по лучшему условию магазина. */
export const catalogInstallmentSchema = z.object({
  monthlyKop: z.int(),
  termMonths: z.int(),
  downKop: z.int(),
});

/** Счётчики ленты: те же фильтры, без порядка и страниц. */
export const catalogFacetsQuerySchema = catalogQueryObject
  .omit({ sort: true, cursor: true, limit: true })
  .refine(priceOrder, priceOrderError);

export const catalogFacetsSchema = z.object({
  /** Сколько товаров подходит под все фильтры. */
  total: z.int(),
  /** Цены подходящих товаров без фильтра цены; товаров нет — null. */
  price: z.object({ minKop: z.int(), maxKop: z.int() }).nullable(),
  /** Магазины с числом товаров (без фильтра магазина), больше товаров — выше. */
  stores: z.array(z.object({ id: z.uuid(), name: z.string(), count: z.int() })),
  /**
   * Города магазинов с числом товаров (без фильтра города), больше — выше;
   * выбранный — всегда, даже с нулём (D-125).
   */
  cities: z.array(z.object({ id: z.int(), name: z.string(), count: z.int() })),
  /**
   * Разделы дерева с числом товаров (без фильтра раздела): у корня — вместе с
   * листьями. Разделов без товаров нет.
   */
  categories: z.array(z.object({ id: z.int(), count: z.int() })),
  /**
   * Столбики цены (без фильтра цены): сколько товаров в каждом из
   * MARKETPLACE.priceBins равных отрезков от price.minKop до price.maxKop + 1
   * копейки. Товаров нет — пусто.
   */
  priceBins: z.array(z.int()),
  /**
   * Фильтры выбранного раздела (D-114): характеристика, вид (список с
   * галочками или чипы), значения с числом товаров без своего же выбора —
   * выбранные всегда в списке, даже с нулём. Без раздела — пусто.
   */
  filters: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["list", "chips"]),
      valuesTotal: z.int(),
      values: z.array(z.object({ value: z.string(), count: z.int() })),
    }),
  ),
});

/** Раздел дерева для покупателя (D-110): корень — parentId null. */
export const catalogCategorySchema = z.object({
  id: z.int(),
  parentId: z.int().nullable(),
  name: z.string(),
  /** Имя иконки (Lucide, «smartphone»); приложение рисует знакомые, иначе сетку. */
  icon: z.string().nullable(),
  sort: z.int(),
});

export const catalogCategoriesSchema = z.object({
  /** Корни и листья по порядку sort; запрещённых для рассрочки (HAL-06) нет. */
  items: z.array(catalogCategorySchema),
});

export const catalogItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  priceKop: z.int(),
  /** Малое фото (подписанная ссылка от корня API); нет — null. */
  photoUrl: z.string().nullable(),
  /** До MARKETPLACE.cardPhotos малых фото по порядку магазина (первое = photoUrl). */
  photoUrls: z.array(z.string()),
  stockStatus: z.enum(["in_stock", "on_order"]),
  /** false — «Только оплата сразу» (бывает только в витрине магазина, D-055). */
  installmentsAllowed: z.boolean(),
  storeId: z.uuid(),
  storeName: z.string(),
  /** Логотип магазина (D-128), подписанная ссылка; нет — инициалы. */
  storeLogoUrl: z.string().nullable(),
  /** null — рассрочки на товар нет (выключена, запрещена или цена вне условий). */
  installment: catalogInstallmentSchema.nullable(),
});

/** Вариант калькулятора: срок, платёж в месяц, первый взнос, всего за товар. */
export const catalogPlanSchema = z.object({
  termMonths: z.int(),
  monthlyKop: z.int(),
  /** Последний платёж; без «равных платежей» бывает меньше обычного. */
  lastKop: z.int(),
  downKop: z.int(),
  /** Взнос и все платежи — сколько человек заплатит за товар целиком. */
  totalKop: z.int(),
});

export const catalogAttributeSchema = z.object({ name: z.string(), value: z.string() });

export const catalogListSchema = z.object({
  items: z.array(catalogItemSchema),
  nextCursor: z.string().nullable(),
});

export const catalogProductParamsSchema = z.object({ id: z.uuid() });

/** Сердечко на товаре (D-113): поставить или снять — по состоянию, повтор — тот же ответ. */
export const favoriteBodySchema = z.object({ favorite: z.boolean() });
export const favoriteSchema = z.object({ productId: z.uuid(), favorite: z.boolean() });

export const catalogProductSchema = z.object({
  id: z.uuid(),
  /** Короткая ссылка /p/:код с превью для мессенджеров (D-126); нет адреса приложения — null. */
  shareUrl: z.string().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  priceKop: z.int(),
  stockStatus: z.enum(["in_stock", "on_order"]),
  /** Рассрочку на товар можно оформить (магазин не выключил, не золото и т. п.). */
  installmentsAllowed: z.boolean(),
  installment: catalogInstallmentSchema.nullable(),
  /**
   * Калькулятор: для каждого срока — лучший вариант при наименьшем взносе по
   * тем же условиям магазина, что «от X ₽/мес» (D-068). Короче срок — выше.
   */
  plans: z.array(catalogPlanSchema),
  /**
   * То же только по условиям, где можно без первого взноса (фильтр «Без
   * взноса»); пусто — таких нет или все варианты plans и так без взноса.
   */
  zeroDownPlans: z.array(catalogPlanSchema),
  /** Раздел дерева («Похожие»): подобран по названию или выбран магазином; нет — null. */
  category: z
    .object({
      id: z.int(),
      name: z.string(),
      parentId: z.int().nullable(),
      parentName: z.string().nullable(),
    })
    .nullable(),
  /** Характеристики, как их ввёл магазин. */
  attributes: z.array(catalogAttributeSchema),
  photos: z.array(z.object({ url: z.string(), thumbUrl: z.string() })),
  /** Публичный профиль магазина: только то, что магазин показывает покупателям. */
  store: z.object({
    id: z.uuid(),
    /** Сколько товаров магазина видно на витрине. */
    productsCount: z.int(),
    name: z.string(),
    /** Логотип магазина (D-128); нет — инициалы. */
    logoUrl: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    /** WhatsApp магазина (D-101), иначе null. */
    whatsapp: z.string().nullable(),
    hours: z.string().nullable(),
  }),
});

export const catalogStoreParamsSchema = z.object({ id: z.uuid() });

/** Витрина магазина: публичный профиль и число товаров. */
export const catalogStoreSchema = z.object({
  id: z.uuid(),
  /** Короткая ссылка /s/:код (D-126); нет адреса приложения — null. */
  shareUrl: z.string().nullable(),
  name: z.string(),
  /** Логотип магазина (D-128); нет — инициалы. */
  logoUrl: z.string().nullable(),
  description: z.string().nullable(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  hours: z.string().nullable(),
  /** На площадке с (проверен), дата YYYY-MM-DD. */
  since: z.iso.date(),
  productsCount: z.int(),
});

export type CatalogQuery = z.infer<typeof catalogQuerySchema>;
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export type CatalogProduct = z.infer<typeof catalogProductSchema>;
export type CatalogFacets = z.infer<typeof catalogFacetsSchema>;
export type CatalogPlan = z.infer<typeof catalogPlanSchema>;
export type CatalogStore = z.infer<typeof catalogStoreSchema>;
export type Favorite = z.infer<typeof favoriteSchema>;
export type CatalogCategory = z.infer<typeof catalogCategorySchema>;
