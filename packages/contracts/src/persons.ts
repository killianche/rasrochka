// Люди платформы (Б-3, D-072): поиск «есть ли человек» по телефону — перед
// тем как завести клиента. Наружу — только «Имя Ф.» и «уже ваш клиент».
import { z } from "zod";

export const personLookupBodySchema = z.object({
  phone: z.string().min(1).max(32).meta({
    description: "Мобильный номер клиента в любой записи: +7 928 …, 8 928 …",
  }),
});

export const personLookupResponseSchema = z.object({
  found: z.boolean(),
  person: z
    .object({
      id: z.uuid().nullable().meta({
        description: "Только если человек уже ваш клиент; чужой id магазину не отдаётся",
      }),
      displayName: z.string().meta({ description: "Имя и первая буква фамилии: «Мурад А.»" }),
      isClient: z.boolean().meta({ description: "Уже клиент вашего магазина" }),
    })
    .nullable(),
  /** Сколько поисков осталось сегодня (лимит — на магазин). */
  leftToday: z.int().min(0),
});

export type PersonLookupResponse = z.infer<typeof personLookupResponseSchema>;
