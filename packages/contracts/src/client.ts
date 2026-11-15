// Приложение покупателя (E1.6, D-079; docs/12 §4): /v1/me/…. Суммы — копейки
// (…Kop), посчитаны базой (выводимые поля договора), приложение их не
// пересчитывает. Оплат в приложении нет (D-097): только данные — договоры,
// график, принятые магазином платежи, PDF.
import { CLIENT, REVERSE_REASONS, SCHEDULE_KINDS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";
import { scheduleVisualFields } from "./contracts";
import { clientDelinquencySchema } from "./delinquency";
import { contractOperationSchema } from "./operations";
import { paymentRecordMethodSchema } from "./payments";

const isoDate = z.iso.date();
// Время — UTC с «Z»: сгенерированный клиент (Hey API) проверяет ответы этой
// же схемой, а смещение «+00:00» из OpenAPI в нём не сохраняется.
const isoDateTime = z.iso.datetime();
const kop = z.int().min(0);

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
  /**
   * Малое фото главного товара договора — подписанная ссылка от корня API
   * («/v1/files/…», до конца следующего часа); нет фото — null (картинка вида товара).
   */
  photoUrl: z.string().nullable(),
  itemsCount: z.int(),
  installmentsTotalKop: kop,
  /** Оплачено деньгами по графику (без взноса); списанное магазином — waivedKop. */
  paidKop: kop,
  /** Списал магазин: скидка, прощение, возврат (E1.9). Не входит в «оплачено». */
  waivedKop: kop,
  /** Принятый первый взнос (0 — без взноса или ещё не принят): полоса — вместе с ним. */
  downPaidKop: kop,
  remainingKop: kop,
  installmentsCount: z.int(),
  installmentsPaid: z.int(),
  nextDueDate: isoDate.nullable(),
  nextDueKop: kop.nullable(),
  overdueKop: kop,
  overdueDays: z.int().min(0),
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

/** Платёж, принятый магазином: подтверждён или отменён (сторно). */
export const clientPaymentSchema = z.object({
  id: z.uuid(),
  amountKop: kop,
  paidOn: isoDate,
  method: paymentRecordMethodSchema,
  source: z.enum(["merchant", "client_report", "online", "import"]),
  status: z.enum(["confirmed", "reversed"]),
  kind: z.string(),
  /** Почему отменён — код; текст для покупателя — в каталоге текстов. */
  reversalCode: z.enum(REVERSE_REASONS).nullable(),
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
    /** Вид графика (D-139). */
    scheduleKind: z.enum(SCHEDULE_KINDS),
  }),
  store: z.object({
    id: z.uuid(),
    name: z.string(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    /** WhatsApp магазина (D-101), иначе null. */
    whatsapp: z.string().nullable(),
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
  /** Отметка просрочки магазина (E1.10): покупателю — только «злостная». */
  delinquency: clientDelinquencySchema,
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
  /**
   * Онлайн-оплата (D-135): магазин подключил ЮKassa — кнопка «Оплатить»; сумма
   * от minKop до остатка (как касса), по умолчанию — очередной платёж.
   */
  onlinePay: z.object({ available: z.boolean(), minKop: kop }),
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
        createdAt: true,
      })
      .extend({ contractId: z.uuid(), number: z.string(), store: z.string() }),
  ),
});

export const clientDocumentParamsSchema = z.object({ id: z.uuid(), docId: z.uuid() });
