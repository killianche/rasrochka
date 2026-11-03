// Формат ошибки API (docs/12-api.md §1):
//   { error: { code: 'payment.exceeds_remaining', message: 'Сумма больше остатка', details } }
// code стабилен — по нему ветвятся клиенты; message — для показа человеку.
import { z } from "zod";

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
