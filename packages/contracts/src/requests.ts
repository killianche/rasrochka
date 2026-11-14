// Заявка в магазин с товара или с витрины магазина (D-105, D-111, D-122,
// D-124). Покупатель: POST/GET /v1/buyer/requests; магазин: /v1/org/requests.
// Деньги — копейки. Статус покупатель видит, причину отказа — только магазин.
import {
  PRODUCT_REQUESTS,
  REQUEST_CANCEL_REASONS,
  REQUEST_DOWN_KINDS,
  REQUEST_STATUSES,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

export const requestDownKindSchema = z.enum(REQUEST_DOWN_KINDS);

/** Статус заявки у магазина: новая → связались → оформили / отказ (D-124). */
export const requestStatusSchema = z.enum(REQUEST_STATUSES);

const cleanText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !HIDDEN_CHARS.test(value.replace(/[\n\r\t]/g, "")), {
      message: t.common.validation.hiddenChars,
    });

/**
 * Заявка покупателя: товар (`productId`) или витрина магазина (`storeId`) —
 * ровно одно из двух; удобный срок, взнос, телефон, комментарий.
 */
export const productRequestBodySchema = z.object({
  /** Заявка с карточки товара. */
  productId: z.uuid().optional(),
  /** Заявка с витрины магазина — без товара, срок — null («обсудим»). */
  storeId: z.uuid().optional(),
  /** Удобный срок из сроков магазина (карточка товара); null — сроков нет или заявка с витрины. */
  termMonths: z.int().min(1).max(120).nullable(),
  downKind: requestDownKindSchema,
  /** Только при «Внесу часть»: сколько готов внести сразу, копейки; null — не указал. */
  downKop: z.int().min(1).max(100_000_000_000).nullable(),
  phone: z.string().min(1).max(32).meta({
    description: "Мобильный номер РФ в любой записи: +7 928 …, 8 928 …",
  }),
  comment: cleanText(PRODUCT_REQUESTS.commentMax).nullable(),
});

/** Общие поля заявки. */
const requestFields = {
  id: z.uuid(),
  /** null — заявка с витрины магазина, без товара. */
  productId: z.uuid().nullable(),
  /** Название и цена товара на момент заявки; null — заявка с витрины. */
  title: z.string().nullable(),
  priceKop: z.int().nullable(),
  /** null — номер стёрт (аккаунт покупателя удалён). */
  phone: z.string().nullable(),
  termMonths: z.int().nullable(),
  downKind: requestDownKindSchema,
  downKop: z.int().nullable(),
  comment: z.string().nullable(),
  createdAt: z.iso.datetime(),
  /** Покупатель отменил заявку (этап 3, D-109) или удалил аккаунт. */
  cancelledAt: z.iso.datetime().nullable(),
  /** Причина отмены покупателем (REQUEST_CANCEL_REASONS); account_deleted — аккаунт удалён. */
  cancelReason: z.string().nullable(),
  /** Статус у магазина (D-124). */
  status: requestStatusSchema,
  /** Когда магазин последний раз сменил статус; null — новая. */
  statusAt: z.iso.datetime().nullable(),
};

/** Заявка глазами покупателя: магазин с контактами, статус без причины отказа. */
export const myProductRequestSchema = z.object({
  ...requestFields,
  /** В архиве: убрал сам или старше PRODUCT_REQUESTS.autoArchiveDays (D-108). */
  archived: z.boolean(),
  /** Первое фото товара сейчас (подписанная ссылка) или null. */
  photoUrl: z.string().nullable(),
  store: z.object({
    id: z.uuid(),
    name: z.string(),
    phone: z.string().nullable(),
    whatsapp: z.string().nullable(),
  }),
});

export const productRequestCreatedSchema = myProductRequestSchema.extend({
  /** Тот же ключ повтора — та же заявка. */
  replay: z.boolean(),
});

export const myProductRequestsSchema = z.object({ items: z.array(myProductRequestSchema) });

/** Заявка глазами магазина. */
export const orgProductRequestSchema = z.object({
  ...requestFields,
  /** Имя — только если покупатель уже клиент магазина (D-111); иначе null. */
  buyerName: z.string().nullable(),
  /** Человек — только свой клиент (для мастера договора); иначе null. */
  clientPersonId: z.uuid().nullable(),
  /** Причина отказа — видит только магазин. */
  declineReason: z.string().nullable(),
});

export const orgProductRequestsQuerySchema = z.object({
  /** new — новые и не отменённые; all — все, новые сверху. */
  filter: z.enum(["new", "all"]).default("new"),
  /** Курсор следующей страницы из nextCursor прошлого ответа. */
  cursor: z.string().max(200).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PRODUCT_REQUESTS.pageMax)
    .default(PRODUCT_REQUESTS.orgPageSize),
});

export const orgProductRequestsSchema = z.object({
  items: z.array(orgProductRequestSchema),
  /** Новых (и не отменённых) — счётчик у пункта меню. */
  unhandled: z.int(),
  /** Есть ещё — курсор следующей страницы («Показать ещё»), иначе null. */
  nextCursor: z.string().nullable(),
});

export const orgProductRequestsSummarySchema = z.object({ unhandled: z.int() });

export const productRequestParamsSchema = z.object({ id: z.uuid() });

/** Сменить статус; причина — только у отказа, по желанию (D-124). */
export const productRequestStatusBodySchema = z.object({
  status: requestStatusSchema,
  reason: cleanText(PRODUCT_REQUESTS.declineReasonMax).nullable().optional(),
});

/** «Убрать в архив» (true) и «Вернуть» (false) — покупатель (D-108). */
export const productRequestArchiveBodySchema = z.object({ archived: z.boolean() });

/** «Отменить заявку» — причина по желанию (D-109). */
export const productRequestCancelBodySchema = z.object({
  reason: z.enum(REQUEST_CANCEL_REASONS).nullable(),
});

export const productRequestDeletedSchema = z.object({ id: z.uuid(), deleted: z.literal(true) });

export type ProductRequestBody = z.infer<typeof productRequestBodySchema>;
export type MyProductRequest = z.infer<typeof myProductRequestSchema>;
export type OrgProductRequest = z.infer<typeof orgProductRequestSchema>;
export type ProductRequestStatusBody = z.infer<typeof productRequestStatusBodySchema>;
