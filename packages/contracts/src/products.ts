// Товары магазина (этап 2 плана каталога, D-053, D-057, D-060, D-061). Цена —
// копейки, граница — 1 млрд ₽ (как у условий рассрочки, MONEY_MAX_KOP).
import { PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";
import { MONEY_MAX_KOP } from "./tariffs";

const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

const priceKop = z.int().min(100).max(MONEY_MAX_KOP).meta({
  description: "Цена при оплате сразу, копейки (не меньше 1 ₽)",
});

export const STOCK_STATUSES = ["in_stock", "on_order", "out"] as const;
export const PRODUCT_STATUSES = ["active", "hidden"] as const;

/** Поля товара, которые меняет магазин; все обязательны при замене (PUT). */
const productFields = {
  title: z
    .string()
    .trim()
    .min(1)
    .max(PRODUCTS.titleMax)
    .refine(visible, { message: t.common.validation.hiddenChars }),
  priceKop,
  /**
   * Пусто — при создании артикул присвоит база («Т-000001»), при замене
   * останется прежним: артикул — ключ товара для загрузки из Excel (D-057).
   */
  sku: z
    .string()
    .trim()
    .max(PRODUCTS.skuMax)
    .refine(visible, { message: t.common.validation.hiddenChars })
    .transform((value) => (value === "" ? null : value))
    .nullable(),
  barcode: z
    .string()
    .regex(/^\d{8,14}$/)
    .nullable()
    .meta({ description: "Штрихкод: 8–14 цифр" }),
  description: z
    .string()
    .trim()
    .max(PRODUCTS.descriptionMax)
    .refine(visible, { message: t.common.validation.hiddenChars })
    .nullable(),
  stockStatus: z.enum(STOCK_STATUSES),
  status: z.enum(PRODUCT_STATUSES).meta({ description: "hidden — скрыт в магазине" }),
  installmentEnabled: z.boolean(),
  /** Характеристики «название — значение» по порядку магазина (0053). */
  attributes: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1)
          .max(PRODUCTS.attributeNameMax)
          .refine(visible, { message: t.common.validation.hiddenChars }),
        value: z
          .string()
          .trim()
          .min(1)
          .max(PRODUCTS.attributeValueMax)
          .refine(visible, { message: t.common.validation.hiddenChars }),
      }),
    )
    .max(PRODUCTS.attributesMax)
    .superRefine((rows, ctx) => {
      // Название в товаре одно: «Цвет» дважды — путаница у покупателя.
      const seen = new Set<string>();
      rows.forEach((row, i) => {
        const key = row.name.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: [i, "name"],
            message: t.products.attributes.duplicate,
          });
        }
        seen.add(key);
      });
    }),
  /**
   * Раздел витрины (лист дерева, D-110): число — выбрал магазин, null —
   * «Подобрать сам» (база подбирает по названию).
   */
  categoryId: z.int().positive().max(2_147_483_647).nullable(),
};

/** Замена: без attributes — характеристики прежние (старые клиенты кабинета). */
export const productReplaceBodySchema = z.object({
  ...productFields,
  attributes: productFields.attributes.optional(),
  /** Без categoryId — раздел прежний. */
  categoryId: productFields.categoryId.optional(),
});

/** Создание: необязательное — обычное значение. */
export const productBodySchema = z.object({
  ...productFields,
  sku: productFields.sku.default(null),
  barcode: productFields.barcode.default(null),
  description: productFields.description.default(null),
  stockStatus: productFields.stockStatus.default("in_stock"),
  status: productFields.status.default("active"),
  installmentEnabled: productFields.installmentEnabled.default(true),
  attributes: productFields.attributes.default([]),
  categoryId: productFields.categoryId.default(null),
});

export const productPhotoSchema = z.object({
  fileId: z.uuid(),
  /** Подписанная ссылка на фото (действует до конца следующего часа). */
  url: z.string(),
  /** Малое фото для списка (320 px); нет малого — то же фото. */
  thumbUrl: z.string(),
  sort: z.int(),
});

/** Base64 картинки: основное ≤ 3 МБ, малое ≤ 200 КБ (после декодирования). */
const base64 = (maxBytes: number) =>
  z
    .string()
    .max(Math.ceil((maxBytes * 4) / 3) + 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/);

export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const THUMB_MAX_BYTES = 200 * 1024;

/** Браузер уменьшает снимок сам (до 1600 и 320 px) и шлёт оба в одном запросе. */
export const productPhotoUploadSchema = z.object({
  image: base64(PHOTO_MAX_BYTES),
  thumb: base64(THUMB_MAX_BYTES),
});

export const productPhotoParamsSchema = z.object({ id: z.uuid(), fileId: z.uuid() });

export const productPhotoOrderSchema = z.object({ fileIds: z.array(z.uuid()).min(1).max(10) });

export const productSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  priceKop: z.int(),
  sku: z.string(),
  barcode: z.string().nullable(),
  description: z.string().nullable(),
  stockStatus: z.enum(STOCK_STATUSES),
  status: z.enum(PRODUCT_STATUSES),
  installmentEnabled: z.boolean(),
  attributes: z.array(z.object({ name: z.string(), value: z.string() })),
  /** Раздел витрины сейчас (подобранный или выбранный); null — не подобрался. */
  categoryId: z.int().nullable(),
  /** true — раздел подбирает база по названию; false — выбрал магазин. */
  categoryAuto: z.boolean(),
  /** Название раздела сейчас — и отключённого, которого нет в списке выбора. */
  categoryName: z.string().nullable(),
  /** Запрещённая категория HAL-06: раздел меняет только площадка (D-110). */
  categoryLocked: z.boolean(),
  archived: z.boolean(),
  photos: z.array(productPhotoSchema),
  /** Особые условия, куда выбран товар: у него считаются только они (D-068). */
  tariffIds: z.array(z.uuid()),
  updatedAt: z.iso.datetime(),
  /**
   * Проверка витрины площадкой (D-129): на проверке, одобрен или отклонён;
   * причину отказа видит магазин — исправить и сохранить, товар снова уйдёт
   * на проверку.
   */
  moderation: z.object({
    status: z.enum(["pending", "listed", "rejected"]),
    reason: z.string().nullable(),
  }),
});

/** «Снять телефоном»: ссылка для QR (15 минут, один товар, до 10 снимков). */
export const photoLinkSchema = z.object({
  /** Секрет ссылки — только в QR; в базе хранится sha256. */
  token: z.string(),
  expiresAt: z.iso.datetime(),
  /** Сколько секунд живёт — по часам сервера. */
  expiresInSec: z.int(),
});

/** Что видит телефон: только название товара и магазина, без цены и служебного. */
export const photoLinkInfoSchema = z.object({
  productTitle: z.string(),
  storeName: z.string(),
  /** Сколько ещё снимков можно добавить. */
  photosLeft: z.int(),
  expiresAt: z.iso.datetime(),
});

export const PRODUCT_FILTERS = ["active", "hidden", "archived", "no_photo", "all"] as const;

export const productListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .refine(visible, { message: t.common.validation.hiddenChars })
    .optional(),
  filter: z.enum(PRODUCT_FILTERS).default("all"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const productListSchema = z.object({
  items: z.array(productSchema),
  nextCursor: z.string().nullable(),
});

/**
 * Раздел для выбора в кабинете — то же дерево, что видит покупатель (корень —
 * parentId null). Выбрать можно только лист — раздел без детей.
 */
export const productCategorySchema = z.object({
  id: z.int(),
  parentId: z.int().nullable(),
  name: z.string(),
  /** Ключ раздела; slug корня — ключ подсказок характеристик в редакторе. */
  slug: z.string(),
  sort: z.int(),
});

export const productCategoriesSchema = z.object({ items: z.array(productCategorySchema) });

export const productIdParamsSchema = z.object({ id: z.uuid() });

export const productBulkBodySchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  action: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("hide") }),
    z.object({ kind: z.literal("show") }),
    z.object({ kind: z.literal("archive") }),
    z.object({ kind: z.literal("restore") }),
    z.object({ kind: z.literal("installment"), enabled: z.boolean() }),
    z.object({ kind: z.literal("stock"), stockStatus: z.enum(STOCK_STATUSES) }),
    z.object({ kind: z.literal("price_set"), priceKop }),
    z.object({
      kind: z.literal("price_add"),
      /** ± рублей, копейки. */
      deltaKop: z.int().min(-MONEY_MAX_KOP).max(MONEY_MAX_KOP),
    }),
    z.object({
      kind: z.literal("price_percent"),
      /** ± доля цены, bp: +10 % = 1000. Итог округляется до рубля. */
      deltaBp: z.int().min(-PRODUCTS.bulkDownMaxBp).max(PRODUCTS.bulkUpMaxBp),
    }),
  ]),
});

export const productBulkResultSchema = z.object({
  updated: z.int(),
  /** Цена упёрлась в границу (1 ₽ или 1 млрд ₽) — у скольких товаров. */
  clamped: z.int(),
});

export type ProductBody = z.infer<typeof productBodySchema>;
export type ProductReplaceBody = z.infer<typeof productReplaceBodySchema>;
export type ProductDto = z.infer<typeof productSchema>;
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type ProductBulkBody = z.infer<typeof productBulkBodySchema>;
export type ProductCategory = z.infer<typeof productCategorySchema>;
