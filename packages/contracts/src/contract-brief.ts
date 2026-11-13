// Коротко о договоре в строках списков (11.11.2026): что купили и когда
// клиент платил в последний раз (шкала «был платёж → следующий»).
import { z } from "zod";

export const contractGoodsSchema = z
  .object({
    /** Самый дорогой товар договора. */
    name: z.string(),
    /** Сколько всего штук в договоре. */
    count: z.int().min(1),
  })
  .nullable();

export const contractBriefFields = {
  goods: contractGoodsSchema,
  /** День последнего платежа без первого взноса; не платил — null. */
  lastPaidOn: z.iso.date().nullable(),
  /** Перенесена из тетради (E2.5, D-121): не подтверждена клиентом — метка «Из тетради». */
  imported: z.boolean(),
};
