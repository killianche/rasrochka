// Онлайн-оплата взноса через ЮKassa магазина (фаза 4, п. 1, D-135). Деньги —
// копейки; ключ магазина в ответы не попадает никогда.
import { ONLINE_PAY_PROBLEMS, ONLINE_PAY_PROVIDERS, ONLINE_PAY_STATUSES } from "@rasrochka/rules";
import { z } from "zod";
import { MONEY_MAX_KOP } from "./tariffs";

const isoDateTime = z.iso.datetime({ offset: true });

export const onlinePayProviderSchema = z.enum(ONLINE_PAY_PROVIDERS);
export const onlinePayStatusSchema = z.enum(ONLINE_PAY_STATUSES);
export const onlinePayProblemSchema = z.enum(ONLINE_PAY_PROBLEMS);

/** Попытка оплаты: покупателю — своя, магазину — список в «Онлайн-оплате». */
export const onlinePaymentSchema = z.object({
  id: z.uuid(),
  contractId: z.uuid(),
  amountKop: z.int().min(1),
  status: onlinePayStatusSchema,
  /** Страница оплаты провайдера (пока ждёт оплаты). */
  confirmationUrl: z.string().nullable(),
  /** Проведённый платёж графика. */
  paymentId: z.uuid().nullable(),
  /** Деньги пришли, но в график не легли — почему. */
  problem: onlinePayProblemSchema.nullable(),
});

export const onlinePayStartBodySchema = z.object({
  amountKop: z.int().min(1).max(MONEY_MAX_KOP),
});

export const onlinePayStartResultSchema = onlinePaymentSchema.extend({
  /** Повтор с тем же Idempotency-Key — та же попытка. */
  replay: z.boolean(),
});

export const onlinePayIdParamsSchema = z.object({ id: z.uuid() });

/** Настройка магазина «Онлайн-оплата» (владелец). */
export const orgOnlinePaySchema = z.object({
  enabled: z.boolean(),
  provider: onlinePayProviderSchema.nullable(),
  shopId: z.string().nullable(),
  testMode: z.boolean(),
  receipts: z.boolean(),
  connectedAt: isoDateTime.nullable(),
  connectedByName: z.string().nullable(),
  /** Адрес для уведомлений ЮKassa (вставить в личный кабинет ЮKassa). */
  webhookUrl: z.string(),
  /** Можно ли подключить демо-оплату (ONLINE_PAY_FAKE=1 в этом окружении). */
  fakeAvailable: z.boolean(),
  attempts: z.array(
    onlinePaymentSchema.extend({
      number: z.string(),
      createdAt: isoDateTime,
    }),
  ),
});

export const orgOnlinePayBodySchema = z.object({
  provider: onlinePayProviderSchema,
  shopId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  /** Секретный ключ ЮKassa (live_… / test_…); у демо-оплаты не нужен. */
  secret: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[\x21-\x7e]+$/)
    .optional(),
});

/** Уведомление провайдера (ЮKassa): верим только id, статус берём запросом. */
export const onlinePayWebhookBodySchema = z
  .object({
    type: z.string().max(40).optional(),
    event: z.string().max(60).optional(),
    object: z.object({ id: z.string().min(1).max(100) }).loose(),
  })
  .loose();

export const onlinePayWebhookParamsSchema = z.object({ provider: onlinePayProviderSchema });

export type OnlinePayment = z.infer<typeof onlinePaymentSchema>;
export type OrgOnlinePay = z.infer<typeof orgOnlinePaySchema>;
export type OnlinePayStartResult = z.infer<typeof onlinePayStartResultSchema>;
