// «Отчёты» магазина (docs/08 §«Отчёты»; 11.11.2026 — владелец просил
// «расширенную и качественную аналитику»): портфель, поступления против
// графика по месяцам, платежи вовремя, сотрудники за месяц, возраст долга.
import { z } from "zod";

/** Суммы по магазину — без потолка одного договора. */
const kop = z.int().min(0);
const count = z.int().min(0);

export const reportsResponseSchema = z.object({
  /** Бизнес-сегодня. */
  date: z.iso.date(),
  portfolio: z.object({
    /** Идут сейчас. */
    activeContracts: count,
    /** Людей с идущими рассрочками. */
    clients: count,
    /** Сколько ещё должны по идущим рассрочкам. */
    remainingKop: kop,
    overdueKop: kop,
    overdueContracts: count,
    completedContracts: count,
  }),
  /** Последние месяцы, от старого к текущему. */
  months: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      /** Пришло: подтверждённые платежи по дню оплаты (взносы тоже), без сторно. */
      collectedKop: kop,
      /** По графику на этот месяц (без списанного магазином). */
      scheduledKop: kop,
      /** Из этого — уже оплачено. */
      scheduledPaidKop: kop,
      newContracts: count,
      /** Сумма новых договоров (цена в рассрочке). */
      newKop: kop,
    }),
  ),
  /**
   * Текущий месяц на сегодня (разбор «Сейфа» 5а, FINANCE.md §1.3, §4.4).
   * «Собрали по графику»: платежи графика со сроком с 1-го числа по вчера и оплаченная
   * их часть — сегодняшние не входят, пока день не кончился. «Пришло в месяце» —
   * все подтверждённые деньги с 1-го: платежи и взносы отдельно (их сумма = collectedKop).
   */
  monthToDate: z.object({
    /** Σ платежей графика со сроком с 1-го по вчера (без списанного магазином). */
    scheduledKop: kop,
    /** Из них оплачено. */
    paidKop: kop,
    /** Пришло с 1-го: платежи (по графику, просрочка, досрочно), без взносов. */
    paymentsKop: kop,
    /** Пришло с 1-го: взносы. */
    downPaymentsKop: kop,
  }),
  /** Платежи по графику со сроком за последние days дней. */
  onTime: z.object({
    days: z.int().min(1),
    due: count,
    /** Оплачены полностью не позже срока. */
    onTime: count,
    /** Оплачены, но позже срока. */
    late: count,
    /** Ещё не оплачены. */
    unpaid: count,
  }),
  /** Сотрудники за текущий месяц: приняли и оформили. */
  staff: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      acceptedKop: kop,
      payments: count,
      contracts: count,
      contractsKop: kop,
    }),
  ),
  aging: z.array(
    z.object({
      fromDays: z.int().min(1),
      toDays: z.int().nullable(),
      contracts: count,
      amountKop: kop,
    }),
  ),
});

export type ReportsResponse = z.infer<typeof reportsResponseSchema>;
