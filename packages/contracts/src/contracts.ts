// Договоры (E1.4, D-075; docs/12 §3.3). Цену и график считает сервер ядром
// по условиям рассрочки; клиент присылает только выбор: клиент, товары,
// условия, срок, взнос, день первого платежа. Деньги — копейки (…Kop).
import {
  CONTRACT_CLAUSES,
  CONTRACT_STATUSES,
  CONTRACTS,
  DOWN_PAYMENT_METHODS,
  GUARANTOR_STATUSES,
  SCHEDULE_KINDS,
} from "@rasrochka/rules";
import { z } from "zod";
import { clientMarkSchema } from "./client-mark";
import { contractBriefFields } from "./contract-brief";
import { orgContractDelinquencySchema } from "./delinquency";
import { contractOperationSchema } from "./operations";
import { MONEY_MAX_KOP } from "./tariffs";

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
const kop = z.int().min(0);
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

export const contractStatusSchema = z.enum(CONTRACT_STATUSES);
export const contractClauseSchema = z.enum(CONTRACT_CLAUSES);
export const downPaymentMethodSchema = z.enum(DOWN_PAYMENT_METHODS);

export const contractItemInputSchema = z.object({
  /** Товар из каталога магазина; null — «товар не из каталога». */
  productId: z.uuid().nullish(),
  name: z.string().trim().min(1).max(CONTRACTS.itemNameMax).refine(visible),
  /** IMEI или серийный номер — по желанию. */
  serial: z.string().trim().max(CONTRACTS.serialMax).refine(visible).nullish(),
  qty: z.int().min(1).max(99),
  unitPriceKop: z.int().min(100).max(MONEY_MAX_KOP),
});

export const scheduleKindSchema = z.enum(SCHEDULE_KINDS).meta({
  description: "Вид графика (D-139): каждый месяц, раз в 2 недели, свой (даты и суммы вручную)",
});

/** Строка своего графика: дата и сумма. Проверяет ядро и база: сумма = к оплате, даты растут. */
export const customScheduleRowSchema = z.object({
  dueDate: isoDate,
  amountKop: z.int().min(CONTRACTS.schedule.custom.minAmountKop).max(MONEY_MAX_KOP),
});

export const contractDraftBodySchema = z
  .object({
  personId: z.uuid(),
  tariffId: z.uuid(),
  items: z.array(contractItemInputSchema).min(1).max(CONTRACTS.itemsMax),
  termMonths: z.int().min(3).max(60),
  downKop: z.int().min(0).max(MONEY_MAX_KOP),
  firstDueDate: isoDate.meta({
    description: "Первый платёж: помесячно — число 1–28; у своего графика — дата первой строки",
  }),
  scheduleKind: scheduleKindSchema.default("monthly"),
  customSchedule: z
    .array(customScheduleRowSchema)
    .min(3)
    .max(CONTRACTS.schedule.custom.maxPayments)
    .nullish()
    .meta({ description: "Строки своего графика — только при scheduleKind = custom" }),
  clauses: z.array(contractClauseSchema).max(CONTRACT_CLAUSES.length).default([]),
  overrideReason: z.string().trim().max(CONTRACTS.reasonMax).nullish().meta({
    description: "Причина, если у клиента просрочка в этом магазине (только владелец, HAL-61)",
  }),
})
  .refine((b) => (b.scheduleKind === "custom") === (b.customSchedule != null), {
    path: ["customSchedule"],
    message: "Строки графика — только у своего графика, и у него обязательно",
  })
  .refine((b) => b.scheduleKind !== "custom" || b.customSchedule?.[0]?.dueDate === b.firstDueDate, {
    path: ["firstDueDate"],
    message: "Первый платёж своего графика — дата первой строки",
  });
export type ContractDraftBody = z.infer<typeof contractDraftBodySchema>;

export const contractIdParamsSchema = z.object({ id: z.uuid() });
export const contractGuarantorParamsSchema = z.object({ id: z.uuid(), personId: z.uuid() });
export const contractDocumentParamsSchema = z.object({ id: z.uuid(), docId: z.uuid() });

export const contractGuarantorBodySchema = z.object({
  relation: z.string().trim().max(CONTRACTS.relationMax).refine(visible).nullish(),
});

export const contractCancelBodySchema = z.object({
  reason: z.string().trim().min(1).max(CONTRACTS.reasonMax),
});

export const contractActivateBodySchema = z.object({
  downPaymentMethod: downPaymentMethodSchema.nullish(),
});

export const contractVerifyBodySchema = z.object({
  otpId: z.uuid(),
  code: z
    .string()
    .regex(/^\d{4,8}$/)
    .optional()
    .meta({ description: "Код — только у провайдера dev (разработка и демо)" }),
});

export const contractPaperBodySchema = z.object({
  /** Фото подписанной страницы, base64 (JPEG, PNG или WebP; браузер уменьшает). */
  image: z.base64().max(8_000_000),
});

export const contractListQuerySchema = z.object({
  status: contractStatusSchema.optional(),
  q: z.string().max(100).optional(),
  personId: z.uuid().optional(),
  /** Только с просрочкой (E1.5). */
  overdue: z.enum(["1"]).optional(),
  /** Оформил этот сотрудник (id пользователя). */
  seller: z.uuid().optional(),
  /** Оформлен с — по (дата по Москве, включительно). */
  from: isoDate.optional(),
  to: isoDate.optional(),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

/** Картинки графика (цикл 10): день оплаты, дни опоздания после льготных, «перенесён». */
export const scheduleVisualFields = {
  paidOn: isoDate.nullable(),
  lateDays: z.int().min(0).nullable(),
  moved: z.boolean(),
};

const personName = {
  lastName: z.string(),
  firstName: z.string(),
  middleName: z.string().nullable(),
};

export const contractListItemSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: contractStatusSchema,
  client: z.object({
    id: z.uuid(),
    ...personName,
    phone: z.string().nullable(),
    mark: clientMarkSchema,
  }),
  totalKop: kop,
  downKop: kop,
  remainingKop: kop,
  /** Списал магазин: скидка, прощение, возврат (E1.9). Не входит в «оплачено». */
  waivedKop: kop,
  termMonths: z.int(),
  nextDueDate: isoDate.nullable(),
  overdueKop: kop,
  createdAt: isoDateTime,
  overdueDays: z.int().min(0),
  nextDueKop: kop.nullable(),
  sellerId: z.uuid().nullable(),
  sellerName: z.string().nullable(),
  ...contractBriefFields,
});

export const contractListResponseSchema = z.object({
  items: z.array(contractListItemSchema),
  total: z.int().min(0),
  pageSize: z.int().min(1),
});

export const contractCardSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: contractStatusSchema,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  activatedAt: isoDateTime.nullable(),
  /** До какого момента договор можно отменить (сервер, CONTRACTS.cancelHours); иначе null. */
  cancelUntil: isoDateTime.nullable(),
  signedOn: isoDate.nullable(),
  closedAt: isoDateTime.nullable(),
  createdByName: z.string().nullable(),
  client: z.object({
    id: z.uuid(),
    ...personName,
    phone: z.string().nullable(),
    /** WhatsApp, который вписал магазин (D-101), иначе null. */
    whatsapp: z.string().nullable(),
    passportMasked: z.string().nullable(),
    mark: clientMarkSchema,
  }),
  tariffId: z.uuid().nullable(),
  tariffName: z.string().nullable(),
  shariaProfile: z.enum(["shafii", "aaoifi", "dum_chr_2026"]),
  priceKop: kop,
  downKop: kop,
  financedKop: kop,
  markupKop: kop,
  totalKop: kop,
  remainingKop: kop,
  termMonths: z.int(),
  paymentDay: z.int(),
  firstDueDate: isoDate,
  scheduleKind: scheduleKindSchema,
  /** Наценка от цены товара, bp — показывается только в профиле «ДУМ ЧР 2026». */
  markupShareBp: z.int().nullable(),
  overdueKop: kop,
  clauses: z.array(contractClauseSchema),
  goodsInspectedAt: isoDateTime.nullable(),
  confirmationMethod: z.enum(["otp", "in_app", "paper"]).nullable(),
  confirmedByClient: z.boolean(),
  /** Перенесена из тетради (E2.5, D-121): клиент не подтверждал — в историю и рейтинг не идёт. */
  imported: z.boolean(),
  /** Покупатель в приложении сказал «Это не я» (D-081): когда, почему, его слова. */
  clientDispute: z
    .object({ at: z.iso.datetime(), reason: z.string(), comment: z.string().nullable() })
    .nullable(),
  items: z.array(
    z.object({
      id: z.uuid(),
      productId: z.uuid().nullable(),
      name: z.string(),
      serial: z.string().nullable(),
      qty: z.int(),
      unitPriceKop: kop,
      amountKop: kop,
    }),
  ),
  schedule: z.array(
    z.object({
      seq: z.int(),
      dueDate: isoDate,
      amountKop: kop,
      paidKop: kop,
      /** Списано магазином: скидка, прощение, уменьшение цены (E1.9). */
      waivedKop: kop,
      /** Осталось оплатить по строке: сумма − оплачено − списано (считает сервер). */
      openKop: kop,
      status: z.string(),
      ...scheduleVisualFields,
    }),
  ),
  guarantors: z.array(
    z.object({
      personId: z.uuid(),
      ...personName,
      phone: z.string().nullable(),
      whatsapp: z.string().nullable(),
      relation: z.string().nullable(),
      /** invited — ждёт согласия в приложении; paper — старая запись фазы 1 (D-120). */
      status: z.enum(GUARANTOR_STATUSES),
    }),
  ),
  signatures: z.array(z.object({ role: z.string(), method: z.string(), signedAt: isoDateTime })),
  documents: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum([
        "contract_pdf",
        "schedule_pdf",
        "return_act",
        "signed_scan",
        "pledge_agreement",
        "passport",
        "income",
        "other",
        "payoff_certificate",
      ]),
      createdAt: isoDateTime,
    }),
  ),
  payments: z.array(
    z.object({
      id: z.uuid(),
      amountKop: kop,
      paidOn: isoDate,
      method: z.string(),
      status: z.string(),
      kind: z.enum(["regular", "down_payment"]),
    }),
  ),
  events: z.array(
    z.object({
      id: z.int(),
      type: z.string(),
      createdAt: isoDateTime,
      actorName: z.string().nullable(),
    }),
  ),
  /** Операции после подписи (E1.9): досрочка, прощение, возврат (и старые «новый график»). */
  operations: z.array(contractOperationSchema),
  /** Отметка просрочки и сама просрочка (E1.10). */
  delinquency: orgContractDelinquencySchema,
});
export type ContractCard = z.infer<typeof contractCardSchema>;
export type ContractListItem = z.infer<typeof contractListItemSchema>;

/** Начало подтверждения: звонок клиента (или код у провайдера dev). */
export const contractConfirmStartSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("call"),
    otpId: z.uuid(),
    expiresInSec: z.int(),
    clientPhoneMasked: z.string(),
    callPhone: z.string(),
    callPhonePretty: z.string(),
  }),
  z.object({
    method: z.literal("code"),
    otpId: z.uuid(),
    expiresInSec: z.int(),
    clientPhoneMasked: z.string(),
    devCode: z.string().optional(),
  }),
]);

export const contractConfirmWaitingSchema = z.object({
  status: z.literal("waiting"),
  retryInSec: z.int(),
});

export const contractDocumentLinkSchema = z.object({
  url: z.string(),
  expiresInSec: z.int(),
});

/**
 * Справка «Долга нет» (цикл 11, Д-8): документ договора с кодом проверки и
 * ссылкой на PDF (5 минут). Повторный запрос — та же справка.
 */
export const payoffCertificateSchema = z.object({
  documentId: z.uuid(),
  number: z.string(),
  /** «7K2M-9QXA-P4TD-H3WN» — группами через дефис, как на справке. */
  verifyCode: z.string(),
  url: z.string(),
  expiresInSec: z.int(),
});

/** Открытая проверка справки по коду: дефисы, пробелы и регистр не важны. */
export const payoffCheckParamsSchema = z.object({ code: z.string().min(1).max(40) });

/** Что подтверждает подлинность — без имени покупателя, сумм и телефона. */
export const payoffCheckResponseSchema = z.object({
  store: z.string(),
  number: z.string(),
  closedOn: isoDate,
  issuedOn: isoDate,
});
