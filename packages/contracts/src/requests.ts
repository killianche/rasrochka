// Заявка в магазин из карточки товара (витрина «итог», этап 2; D-105, D-107,
// D-111). Покупатель: POST/GET /v1/buyer/requests; магазин: /v1/org/requests.
// Деньги — копейки. Отметку «обработана» покупателю не отдаём (D-107).
import { PRODUCT_REQUESTS, REQUEST_CANCEL_REASONS, REQUEST_DOWN_KINDS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

export const requestDownKindSchema = z.enum(REQUEST_DOWN_KINDS);

/** Заявка покупателя: удобный срок, взнос, телефон, комментарий. */
export const productRequestBodySchema = z.object({
  productId: z.uuid(),
  /** Удобный срок из сроков магазина (карточка товара); null — у магазина сроков нет. */
  termMonths: z.int().min(1).max(120).nullable(),
  downKind: requestDownKindSchema,
  /** Только при «Внесу часть»: сколько готов внести сразу, копейки; null — не указал. */
  downKop: z.int().min(1).max(100_000_000_000).nullable(),
  phone: z.string().min(1).max(32).meta({
    description: "Мобильный номер РФ в любой записи: +7 928 …, 8 928 …",
  }),
  comment: z
    .string()
    .trim()
    .max(PRODUCT_REQUESTS.commentMax)
    .refine((value) => !HIDDEN_CHARS.test(value.replace(/[\n\r\t]/g, "")), {
      message: t.common.validation.hiddenChars,
    })
    .nullable(),
});

/** Общие поля заявки. */
const requestFields = {
  id: z.uuid(),
  productId: z.uuid(),
  /** Название и цена товара на момент заявки. */
  title: z.string(),
  priceKop: z.int(),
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
};

/** Заявка глазами покупателя: магазин с контактами, без отметки магазина (D-107). */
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
  /** Отметка «обработана» — видит только магазин. */
  handledAt: z.iso.datetime().nullable(),
});

export const orgProductRequestsQuerySchema = z.object({
  /** new — необработанные и не отменённые; all — все. */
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
  /** Необработанных (и не отменённых) — счётчик у пункта меню. */
  unhandled: z.int(),
  /** Есть ещё — курсор следующей страницы («Показать ещё»), иначе null. */
  nextCursor: z.string().nullable(),
});

export const orgProductRequestsSummarySchema = z.object({ unhandled: z.int() });

export const productRequestParamsSchema = z.object({ id: z.uuid() });

export const productRequestHandleBodySchema = z.object({ handled: z.boolean() });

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
