// Платежи и касса (E1.5, D-076; docs/12 §3.4). Разнесение считает сервер ядром
// по порядку из условий договора; клиент присылает только сумму и способ.
// Деньги — копейки (…Kop), даты платежа — по Москве.
import { PAYMENT_METHODS, PAYMENTS, REVERSE_REASONS } from "@rasrochka/rules";
import { z } from "zod";
import { clientMarkSchema } from "./client-mark";
import { contractBriefFields } from "./contract-brief";
import { MONEY_MAX_KOP } from "./tariffs";

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
const kop = z.int().min(0);
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
/**
 * Способ уже принятого платежа (что показать): способы кассы и «онлайн» —
 * оплата покупателя через ЮKassa магазина (D-135). Принять в кассе «онлайн» нельзя.
 */
export const paymentRecordMethodSchema = z.enum([...PAYMENT_METHODS, "online"]);
export const reverseReasonSchema = z.enum(REVERSE_REASONS);
export const paymentStatusSchema = z.enum(["pending", "confirmed", "rejected", "reversed"]);

export const paymentAcceptBodySchema = z.object({
  amountKop: z.int().min(1).max(MONEY_MAX_KOP),
  method: paymentMethodSchema,
  comment: z.string().trim().max(PAYMENTS.commentMax).refine(visible).nullish(),
  /**
   * Кассир подтвердил необычную сумму (больше PAYMENTS.unusualDueMultiple × «к
   * оплате сейчас»). Без него такая сумма — 409 payment.unusual_amount (цикл 13).
   */
  confirmUnusual: z.boolean().optional(),
  /**
   * Приём без сети (цикл 13, D-029): время приёма по часам телефона с поправкой
   * сверки. Окно — OFFLINE.acceptMaxAgeHours назад и acceptFutureToleranceMinutes
   * вперёд; день платежа — по этому времени.
   */
  deviceAt: isoDateTime.optional(),
  /** Телефон, на котором приняли (создаётся при установке приложения). */
  deviceId: z.uuid().optional(),
});

export const paymentReverseBodySchema = z.object({
  reason: reverseReasonSchema,
  /** Обязателен для «другое» (PAYMENTS.reverse.textRequiredFor). */
  text: z.string().trim().max(PAYMENTS.reasonMax).refine(visible).nullish(),
});

export const paymentIdParamsSchema = z.object({ paymentId: z.uuid() });

export const paymentSchema = z.object({
  id: z.uuid(),
  contractId: z.uuid(),
  amountKop: kop,
  paidOn: isoDate,
  method: z.string(),
  source: z.enum(["merchant", "client_report", "online", "import"]),
  status: paymentStatusSchema,
  kind: z.enum(["regular", "down_payment"]),
  createdAt: isoDateTime,
  receivedById: z.uuid().nullable(),
  receivedByName: z.string().nullable(),
  comment: z.string().nullable(),
  rejectReason: z.string().nullable(),
  reversedAt: isoDateTime.nullable(),
  reversalCode: reverseReasonSchema.nullable(),
  reversalReason: z.string().nullable(),
  hasEvidence: z.boolean(),
  /** Сколько легло на какой платёж графика. */
  allocations: z.array(z.object({ seq: z.int().min(1), amountKop: kop })),
  /** Этот сотрудник может сделать сторно (роль, свой ли, срок). */
  canReverse: z.boolean(),
  /** Принят без сети: время по телефону; null — принят с сетью. */
  deviceAt: isoDateTime.nullable(),
  /**
   * Похожий приём (D-092): тот же договор, сумма и день, что у similarTo.
   * open — владелец ещё не решил; different — «это разные платежи».
   */
  similarTo: z.uuid().nullable(),
  similarStatus: z.enum(["open", "different"]).nullable(),
});
export type PaymentDto = z.infer<typeof paymentSchema>;

export const paymentListResponseSchema = z.object({ items: z.array(paymentSchema) });

export const paymentResultSchema = z.object({
  payment: paymentSchema,
  remainingKop: kop,
  completed: z.boolean(),
  /** Чек ушёл клиенту (SMS); false — у клиента нет телефона. */
  receiptSent: z.boolean(),
  /** Чек: ушёл, не ушёл (сбой SMS), некуда (у клиента нет телефона). На повтор — как в первый раз. */
  receipt: z.enum(["sent", "sending", "failed", "noPhone"]),
  /** Повтор с тем же Idempotency-Key: второго платежа нет. */
  replay: z.boolean(),
});

const personShort = z.object({
  personId: z.uuid(),
  lastName: z.string(),
  firstName: z.string(),
  phone: z.string().nullable(),
  /** WhatsApp, который вписал магазин (D-101), иначе null. */
  whatsapp: z.string().nullable(),
  mark: clientMarkSchema,
});

/** Строка «Сегодня»: договор, клиент, сколько ждём. */
export const todayRowSchema = z.object({
  contractId: z.uuid(),
  number: z.string(),
  client: personShort,
  dueKop: kop,
  dueDate: isoDate.nullable(),
  overdueKop: kop,
  overdueDays: z.int().min(0),
  remainingKop: kop,
  /** Сколько раз сегодня напоминали со своего телефона (E1.11). */
  remindedToday: z.int().min(0),
  /** Сегодня напомнило приложение (E1.7, D-133): push или SMS; null — нет. */
  autoReminded: z.enum(["push", "sms"]).nullable(),
  ...contractBriefFields,
});

/** Кто и когда принял (строка «Проверьте: два приёма»). */
const checkSideSchema = z.object({
  by: z.string().nullable(),
  at: isoDateTime,
  /** Принят без сети — время по телефону. */
  offline: z.boolean(),
});

/**
 * «Проверьте» (D-092, цикл 13): похожий приём (тот же договор, сумма и день) и
 * приём без сети, который сервер не принял (деньги у кассира). Только тем, у
 * кого payments.reviewSimilar; остальным пусто.
 */
export const todayCheckSchema = z.object({
  kind: z.enum(["similar", "rejected"]),
  /** similar — id второго платежа; rejected — id записи об отказе. */
  id: z.uuid(),
  contractId: z.uuid().nullable(),
  number: z.string().nullable(),
  client: z.object({ lastName: z.string(), firstName: z.string() }).nullable(),
  amountKop: kop,
  /** Первый приём (только similar). */
  first: checkSideSchema.nullable(),
  second: checkSideSchema,
  /** Почему сервер не принял (только rejected): код отказа. */
  code: z.string().nullable(),
});
export type TodayCheck = z.infer<typeof todayCheckSchema>;

export const paymentCheckBodySchema = z.object({
  note: z.string().trim().min(1).max(PAYMENTS.reasonMax).refine(visible),
});
export const paymentRejectionParamsSchema = z.object({ id: z.uuid() });

export const todayResponseSchema = z.object({
  date: isoDate,
  checks: z.array(todayCheckSchema),
  overdue: z.array(todayRowSchema),
  dueToday: z.array(todayRowSchema),
  /** Итог дня — что видит этот сотрудник (CASH.allStaffRoles — всех). */
  total: z.object({
    /** Итог дня = принято − сторно (как «Касса», cashDay); бывает меньше нуля:
     *  утром сторнировали вчерашний платёж, сегодня ещё ничего не приняли. */
    amountKop: z.int(),
    acceptedKop: kop,
    count: z.int().min(0),
    reversedKop: kop,
    reversedCount: z.int().min(0),
    /** Кто сколько принял сегодня (E1.9б) — тем, кто видит кассу всех; остальным пусто. */
    byStaff: z.array(
      z.object({ name: z.string().nullable(), amountKop: kop, count: z.int().min(0) }),
    ),
  }),
  /**
   * Пришло по дням за последние COLLECTIONS.sparkDays (цикл 10, мини-график «Сегодня»):
   * подтверждённые платежи без сторнированных; кассе своей — только свои.
   */
  days: z.array(z.object({ date: isoDate, amountKop: kop })),
  /** Те же дни на COLLECTIONS.sparkDays раньше — пунктир «прошлые две недели» (цикл 11). */
  previousDays: z.array(z.object({ date: isoDate, amountKop: kop })),
  /**
   * Кто уже заплатил сегодня (этап 4 «Сейфа», строка «Уже заплатили»): по людям,
   * подтверждённые платежи бизнес-дня (взносы тоже), без сторнированных и без
   * перенесённых из тетради; кассиру — только принятые им (как касса). Свежие
   * сверху; contractId — договор последнего платежа человека.
   * Σ amountKop = total.acceptedKop − сторнированные из принятых сегодня; с
   * total.amountKop расходится только на сторно сегодня платежа прошлых дней —
   * эти деньги вернули, но сегодня их никто не платил.
   */
  /**
   * «По графику на сегодня» (разбор «Сейфа» 5а, FINANCE.md §1.3): Σ платежей графика
   * со сроком сегодня — оплаченных и нет, за вычетом списаний. Не зависит от того,
   * сколько пришло: принесённая просрочка или взнос план дня не увеличивают.
   */
  scheduledTodayKop: kop,
  paidToday: z.array(
    z.object({
      personId: z.uuid(),
      lastName: z.string(),
      firstName: z.string(),
      amountKop: kop,
      contractId: z.uuid(),
    }),
  ),
  /** Покупатель сказал «Это не я» на договоре, который ждёт подтверждения (D-081). */
  disputes: z.array(
    z.object({
      contractId: z.uuid(),
      number: z.string(),
      client: z.object({
        lastName: z.string(),
        firstName: z.string(),
        phone: z.string().nullable(),
        whatsapp: z.string().nullable(),
      }),
      reason: z.string(),
      comment: z.string().nullable(),
      at: z.iso.datetime(),
    }),
  ),
  /**
   * Первые шаги нового магазина (разбор цикла 6, В-1): что уже есть. Кабинет
   * показывает список, пока нет ни одного оформленного договора.
   */
  setup: z.object({
    tariffs: z.boolean(),
    products: z.boolean(),
    clients: z.boolean(),
    contracts: z.boolean(),
    /** Есть ещё сотрудник или приглашение (E1.8). */
    staff: z.boolean(),
  }),
});

export const cashQuerySchema = z.object({ date: isoDate.optional() });

export const cashResponseSchema = z.object({
  /** Старые серверы возвращают только итоги и отмены. */
  receipts: z
    .array(
      z.object({
        paymentId: z.uuid(),
        contractId: z.uuid(),
        number: z.string(),
        goods: z.string().nullable(),
        amountKop: kop,
        method: z.string(),
        kind: z.string(),
        at: isoDateTime,
      }),
    )
    .optional(),
  date: isoDate,
  /** Видны только свои платежи (роль не из CASH.allStaffRoles). */
  onlyOwn: z.boolean(),
  /** Принято за день — и то, что потом сторнировали: вчерашний день задним числом не меняется. */
  totalKop: kop,
  count: z.int().min(0),
  /** Сторно, сделанные в этот день (и по платежам прошлых дней). */
  reversedKop: kop,
  reversedCount: z.int().min(0),
  /** Итог дня = принято − сторно (может быть меньше нуля, если сторно больше). */
  netKop: z.int(),
  byMethod: z.array(z.object({ method: z.string(), amountKop: kop, count: z.int().min(0) })),
  byStaff: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      role: z.string().nullable(),
      amountKop: kop,
      count: z.int().min(0),
    }),
  ),
  /**
   * Сторно за день (разбор цикла 13, Б-3): кто, по какому договору, сколько и
   * почему — схема «принял — сторно — в карман» видна владельцу без поиска по договорам.
   */
  reversals: z.array(
    z.object({
      paymentId: z.uuid(),
      contractId: z.uuid(),
      number: z.string(),
      amountKop: kop,
      reasonCode: z.string().nullable(),
      reason: z.string().nullable(),
      /** Кто сторнировал и кто принимал (бывает один человек). */
      byName: z.string().nullable(),
      receivedByName: z.string().nullable(),
      at: isoDateTime,
    }),
  ),
});

/** Прогноз поступлений по графикам и возраст долга (E1.9б, D-084; COLLECTIONS). */
export const collectionsResponseSchema = z.object({
  date: isoDate,
  weeks: z.array(
    z.object({ from: isoDate, to: isoDate, amountKop: kop, payments: z.int().min(0) }),
  ),
  months: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      /** Границы периода для списка платежей (текущий месяц — с сегодня). */
      from: isoDate,
      to: isoDate,
      amountKop: kop,
      payments: z.int().min(0),
    }),
  ),
  aging: z.array(
    z.object({
      fromDays: z.int().min(1),
      /** null — «больше N дней». */
      toDays: z.int().nullable(),
      contracts: z.int().min(0),
      amountKop: kop,
    }),
  ),
  overdueKop: kop,
});

/** Платежи периода — по касанию столбика прогноза (цикл 11). Та же выборка, что у столбика. */
export const forecastQuerySchema = z.object({ from: isoDate, to: isoDate });

export const forecastRowsResponseSchema = z.object({
  from: isoDate,
  to: isoDate,
  totalKop: kop,
  items: z.array(
    z.object({
      contractId: z.uuid(),
      number: z.string(),
      client: z.object({
        personId: z.uuid(),
        lastName: z.string(),
        firstName: z.string(),
        mark: clientMarkSchema,
      }),
      dueDate: isoDate,
      amountKop: kop,
    }),
  ),
});

/** «Выгрузить за месяц» (цикл 11, Д-8): месяц YYYY-MM; файл — downloadFileSchema. */
export const cashExportQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});
