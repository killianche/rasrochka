// Приложение покупателя (E1.6, D-079; docs/12 §4): /v1/me/… и реквизиты
// магазина для оплаты (/v1/org/payment-details). Суммы — копейки (…Kop),
// посчитаны базой (выводимые поля договора), приложение их не пересчитывает.
import { CLIENT, PAYMENT_DETAILS, REVERSE_REASONS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";
import { scheduleVisualFields } from "./contracts";
import { clientHardshipSchema, hardshipBlockSchema } from "./hardship";
import { contractOperationSchema } from "./operations";
import { paymentMethodSchema, paymentStatusSchema } from "./payments";

const isoDate = z.iso.date();
// Время — UTC с «Z»: сгенерированный клиент (Hey API) проверяет ответы этой
// же схемой, а смещение «+00:00» из OpenAPI в нём не сохраняется.
const isoDateTime = z.iso.datetime();
const kop = z.int().min(0);
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(visible)
    .transform((v) => (v === "" ? null : v))
    .nullable();

// ---------------------------------------------------------------- привязка (D-079)

export const identityStateSchema = z.object({
  /** Личность подтверждена в этой сессии — рассрочки можно показывать. */
  verified: z.boolean(),
  /** Человек уже привязан к этому номеру. */
  linked: z.boolean(),
  /** По номеру нашли человека (или он привязан). */
  found: z.boolean(),
  /** «М*** А***» — больше ничего до подтверждения. */
  maskedName: z.string().nullable(),
  /** Чем подтверждать: 4 цифры паспорта, дата рождения или только через магазин. */
  check: z.enum(["passport", "birth_date", "store"]).nullable(),
  attemptsLeft: z.int().min(0),
});

export const identityVerifyBodySchema = z
  .object({
    passportTail: z
      .string()
      .regex(new RegExp(`^\\d{${CLIENT.identity.passportDigits}}$`))
      .optional(),
    birthDate: isoDate.optional(),
  })
  .refine((b) => (b.passportTail === undefined) !== (b.birthDate === undefined), {
    message: t.api.client.identityOneOf,
  });

export const identityVerifyResponseSchema = z.object({
  ok: z.boolean(),
  attemptsLeft: z.int().min(0).nullable(),
});

// ---------------------------------------------------------------- рассрочки

export const clientContractStatusSchema = z.enum(CLIENT.contractStatuses);

export const clientContractRowSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: clientContractStatusSchema,
  store: z.object({ id: z.uuid(), name: z.string() }),
  title: z.string().nullable(),
  itemsCount: z.int(),
  installmentsTotalKop: kop,
  /** Оплачено деньгами по графику (без взноса); списанное магазином — waivedKop. */
  paidKop: kop,
  /** Списал магазин: скидка, прощение, возврат (E1.9). Не входит в «оплачено». */
  waivedKop: kop,
  remainingKop: kop,
  installmentsCount: z.int(),
  installmentsPaid: z.int(),
  nextDueDate: isoDate.nullable(),
  nextDueKop: kop.nullable(),
  overdueKop: kop,
  overdueDays: z.int().min(0),
  /** «Я оплатил» на проверке у магазина. */
  pendingKop: kop,
  /** Почему «Мне сейчас трудно платить» подать нельзя (null — можно); Х-12, 0038. */
  hardshipBlock: hardshipBlockSchema,
  activatedAt: isoDateTime.nullable(),
  closedAt: isoDateTime.nullable(),
  /** Договор ждёт подтверждения этого человека в приложении (D-081) — первым на «Рассрочках». */
  awaitsMe: z.boolean(),
});

export const clientContractsResponseSchema = z.object({
  summary: z.object({
    remainingKop: kop,
    overdueKop: kop,
    overdueDays: z.int().min(0),
    pendingKop: kop,
    next: z
      .object({
        contractId: z.uuid(),
        number: z.string(),
        date: isoDate,
        amountKop: kop,
        /** Дата прошла, но льготные дни ещё идут: не просрочка, а «срок был …». */
        late: z.boolean(),
        store: z.string(),
      })
      .nullable(),
  }),
  contracts: z.array(clientContractRowSchema),
});

export const paymentDetailsSchema = z.object({
  sbpPhone: z.string().nullable(),
  sbpBank: z.string().nullable(),
  recipient: z.string().nullable(),
  cardNumber: z.string().nullable(),
  cashAddress: z.string().nullable(),
  cashHours: z.string().nullable(),
  note: z.string().nullable(),
});

export const clientPaymentSchema = z.object({
  id: z.uuid(),
  amountKop: kop,
  paidOn: isoDate,
  method: paymentMethodSchema,
  source: z.enum(["merchant", "client_report", "online", "import"]),
  status: paymentStatusSchema,
  kind: z.string(),
  /** Почему отменён — код; текст для покупателя — в каталоге текстов. */
  reversalCode: z.enum(REVERSE_REASONS).nullable(),
  /** «Магазин не нашёл платёж»: причина, которую магазин написал покупателю. */
  rejectReason: z.string().nullable(),
  hasScreenshot: z.boolean(),
  createdAt: isoDateTime,
  confirmedAt: isoDateTime.nullable(),
  reversedAt: isoDateTime.nullable(),
});

export const clientContractCardSchema = clientContractRowSchema.extend({
  dealType: z.string(),
  buyerLastName: z.string(),
  prices: z.object({
    cashPriceKop: kop,
    downPaymentKop: kop,
    markupKop: kop,
    totalPriceKop: kop,
    termMonths: z.int(),
  }),
  store: z.object({
    id: z.uuid(),
    name: z.string(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    payment: paymentDetailsSchema.nullable(),
  }),
  items: z.array(z.object({ name: z.string(), qty: z.int(), amountKop: kop })),
  schedule: z.array(
    z.object({
      seq: z.int(),
      dueDate: isoDate,
      amountKop: kop,
      paidKop: kop,
      waivedKop: kop,
      status: z.string(),
      ...scheduleVisualFields,
    }),
  ),
  payments: z.array(clientPaymentSchema),
  documents: z.array(z.object({ id: z.uuid(), kind: z.string(), createdAt: isoDateTime })),
  /** Что магазин сделал с договором после подписи (E1.9): история покупателя. */
  operations: z.array(contractOperationSchema),
  /** «Мне сейчас трудно платить» и отметка просрочки (E1.10). */
  hardship: clientHardshipSchema,
  /** Раскрытие условий (08 §1.2, E1.6г): то, что показывает экран подтверждения. */
  terms: z.object({
    shariaProfile: z.string(),
    /** «= X % от цены товара» — только профиль «ДУМ ЧР 2026»; считает ядро на сервере. */
    markupShareBp: z.int().nullable(),
    clauses: z.array(z.string()),
    guarantors: z.array(
      z.object({ name: z.string(), relation: z.string().nullable(), status: z.string() }),
    ),
    confirmation: z.object({
      /** Договор этого человека (не поручителя) — можно подтверждать. */
      isBuyer: z.boolean(),
      confirmed: z.boolean(),
      method: z.enum(["otp", "in_app", "paper"]).nullable(),
      confirmedAt: isoDateTime.nullable(),
      disputedAt: isoDateTime.nullable(),
      disputeReason: z.enum(CLIENT.disputeReasons).nullable(),
      /** Хэш PDF условий — вернуть в «Подтверждаю»: подтверждаются именно эти условия. */
      documentSha256: z.string().nullable(),
    }),
  }),
});

/** «Подтверждаю» (D-081): хэш PDF условий, которые человек видел. */
export const clientConfirmBodySchema = z.object({
  documentSha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export const clientConfirmResponseSchema = z.object({
  /** Подтверждено раньше (повтор нажатия) — тот же результат. */
  already: z.boolean(),
  method: z.enum(["otp", "in_app", "paper"]).nullable(),
});

/** «Это не я» (D-081): причина из CLIENT.disputeReasons; «другое» — с текстом. */
export const clientDisputeBodySchema = z.object({
  reason: z.enum(CLIENT.disputeReasons),
  comment: z.string().max(CLIENT.disputeCommentMax).nullable().optional(),
});
export const clientDisputeResponseSchema = z.object({ already: z.boolean() });

export const clientPaymentsResponseSchema = z.object({
  /** Неоплаченные строки графика до CLIENT.upcomingDays вперёд, включая просроченные. */
  due: z.array(
    z.object({
      contractId: z.uuid(),
      number: z.string(),
      store: z.string(),
      seq: z.int(),
      dueDate: isoDate,
      amountKop: kop,
      status: z.string(),
    }),
  ),
  history: z.array(
    clientPaymentSchema
      .pick({
        id: true,
        amountKop: true,
        paidOn: true,
        method: true,
        source: true,
        status: true,
        kind: true,
        reversalCode: true,
        rejectReason: true,
        createdAt: true,
      })
      .extend({ contractId: z.uuid(), number: z.string(), store: z.string() }),
  ),
});

export const clientDocumentParamsSchema = z.object({ id: z.uuid(), docId: z.uuid() });

// ---------------------------------------------------------------- реквизиты магазина

/** PUT /v1/org/payment-details: всё необязательно; СБП — тремя полями сразу. */
export const paymentDetailsBodySchema = z
  .object({
    sbpPhone: z.string().trim().max(32).nullable(),
    sbpBank: text(PAYMENT_DETAILS.bankMax),
    recipient: text(PAYMENT_DETAILS.recipientMax),
    cardNumber: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().regex(/^(\d{16,19})?$/))
      .transform((v) => (v === "" ? null : v))
      .nullable(),
    cashAddress: text(PAYMENT_DETAILS.addressMax),
    cashHours: text(PAYMENT_DETAILS.hoursMax),
    note: text(PAYMENT_DETAILS.noteMax),
  })
  .refine(
    (b) =>
      (b.sbpPhone === null || b.sbpPhone === "") === (b.sbpBank === null) &&
      (b.sbpBank === null) === (b.recipient === null),
    { message: "sbp", path: ["sbpPhone"] },
  );

export const paymentDetailsResponseSchema = z.object({
  details: paymentDetailsSchema.nullable(),
  updatedAt: isoDateTime.nullable(),
});
