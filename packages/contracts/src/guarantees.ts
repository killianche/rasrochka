// Поручитель в приложении покупателя (E2.4, D-120; 05 §6, 08 §1.2 «Я
// поручитель»). Только этот договор: ни телефона, ни паспорта, ни заметок
// магазина, ни других рассрочек покупателя. Деньги — копейки целым числом.
import { z } from "zod";

const kop = z.int().min(0);

/** invited — ждёт ответа; confirmed — «Я поручитель»; declined — «Не согласен». */
export const guaranteeStatusSchema = z.enum(["invited", "confirmed", "declined"]);

export const myGuaranteeRowSchema = z.object({
  contractId: z.uuid(),
  number: z.string(),
  store: z.string(),
  /** Имя и буква фамилии покупателя: «Мурад А.». */
  buyer: z.string(),
  relation: z.string().nullable(),
  status: guaranteeStatusSchema,
  contractStatus: z.string(),
  installmentsTotalKop: kop,
  /** Остаток — только после «Я поручитель». */
  remainingKop: kop.nullable(),
  overdueKop: kop,
  overdueDays: z.int().min(0),
  /** Просрочка от CONTRACTS.guarantorNotifyDays — плашка на «Главной». */
  alert: z.boolean(),
});

export const myGuaranteesSchema = z.object({ items: z.array(myGuaranteeRowSchema) });

export const myGuaranteeSchema = myGuaranteeRowSchema.extend({
  totalPriceKop: kop,
  downKop: kop,
  termMonths: z.int().min(1),
  /** joint — солидарно; subsidiary — сначала с покупателя. */
  liability: z.enum(["joint", "subsidiary"]),
  limitKop: kop.nullable(),
  items: z.array(z.object({ name: z.string(), qty: z.int().min(1) })),
  schedule: z.array(z.object({ dueDate: z.iso.date(), amountKop: kop })),
  nextDueDate: z.iso.date().nullable(),
  nextDueKop: kop.nullable(),
  /** Хэш PDF условий — им подписывается «Я поручитель»; null — ответить уже нельзя. */
  documentSha256: z.string().nullable(),
});

export const guaranteeParamsSchema = z.object({ contractId: z.uuid() });

export const guaranteeConfirmBodySchema = z.object({
  documentSha256: z.string().regex(/^[0-9a-f]{64}$/),
});

export const guaranteeAnswerSchema = z.object({
  contractId: z.uuid(),
  status: z.enum(["confirmed", "declined"]),
});

export type MyGuaranteeRow = z.infer<typeof myGuaranteeRowSchema>;
export type MyGuarantee = z.infer<typeof myGuaranteeSchema>;
