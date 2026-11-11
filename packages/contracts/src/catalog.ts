// Витрина площадки для покупателя (фаза 3, docs/07; первая итерация
// 11.11.2026): /v1/buyer/catalog. Товары всех работающих магазинов — только
// публичные поля: ни артикула, ни штрихкода, ни служебного. «от X ₽/мес»
// считает сервер ядром (lowestMonthly) по условиям магазина — сами условия
// покупателю не уходят. Цены — копейки.
import { MARKETPLACE, MARKETPLACE_SECTIONS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

export const catalogQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(MARKETPLACE.queryMax)
    .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars })
    .optional(),
  section: z.enum(MARKETPLACE_SECTIONS).optional(),
  sort: z.enum(MARKETPLACE.sorts).default("new"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MARKETPLACE.pageMax).default(MARKETPLACE.pageSize),
});

/** «от X ₽/мес»: наименьший платёж при минимальном взносе по лучшему условию магазина. */
export const catalogInstallmentSchema = z.object({
  monthlyKop: z.int(),
  termMonths: z.int(),
  downKop: z.int(),
});

export const catalogItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  priceKop: z.int(),
  /** Малое фото (подписанная ссылка от корня API); нет — null. */
  photoUrl: z.string().nullable(),
  storeName: z.string(),
  /** null — рассрочки на товар нет (выключена, запрещена или цена вне условий). */
  installment: catalogInstallmentSchema.nullable(),
});

export const catalogListSchema = z.object({
  items: z.array(catalogItemSchema),
  nextCursor: z.string().nullable(),
});

export const catalogProductParamsSchema = z.object({ id: z.uuid() });

export const catalogProductSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  priceKop: z.int(),
  stockStatus: z.enum(["in_stock", "on_order"]),
  /** Рассрочку на товар можно оформить (магазин не выключил, не золото и т. п.). */
  installmentsAllowed: z.boolean(),
  installment: catalogInstallmentSchema.nullable(),
  photos: z.array(z.object({ url: z.string(), thumbUrl: z.string() })),
  /** Публичный профиль магазина: только то, что магазин показывает покупателям. */
  store: z.object({
    name: z.string(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    /** WhatsApp магазина (D-101), иначе null. */
    whatsapp: z.string().nullable(),
    hours: z.string().nullable(),
  }),
});

export type CatalogQuery = z.infer<typeof catalogQuerySchema>;
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export type CatalogProduct = z.infer<typeof catalogProductSchema>;
