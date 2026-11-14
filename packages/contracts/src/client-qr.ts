// QR клиента (E2.8, D-123; 08 §1.2 «Мой QR», 08 §4.2). В коде — только ключ
// (`rq1.` + 256 бит), без имени, телефона и id. Скан находит только своего
// клиента магазина; чужому — «не ваш клиент» без сведений.
import { CLIENT_QR_CODE } from "@rasrochka/rules";
import { z } from "zod";

/** Новый код покупателя: показать QR до expiresAt, потом взять новый. */
export const myQrSchema = z.object({
  id: z.uuid(),
  code: z.string().regex(CLIENT_QR_CODE),
  expiresAt: z.iso.datetime(),
  /** Сколько живёт код по часам сервера: телефон считает срок от ответа, а не по своим часам. */
  expiresInSec: z.int().min(1),
});

export const myQrParamsSchema = z.object({ id: z.uuid() });

/** Свой код: действует / отсканирован магазином store / устарел. */
export const myQrStatusSchema = z.object({
  status: z.enum(["active", "scanned", "expired"]),
  store: z.string().nullable(),
  scannedAt: z.iso.datetime().nullable(),
});

export const clientQrScanBodySchema = z.object({
  code: z.string().trim().regex(CLIENT_QR_CODE),
});

/** client — свой клиент (открыть карточку); not_client — ничего о человеке. */
export const clientQrScanSchema = z.discriminatedUnion("result", [
  z.object({ result: z.literal("client"), personId: z.uuid() }),
  z.object({ result: z.literal("not_client") }),
]);

export type MyQr = z.infer<typeof myQrSchema>;
export type MyQrStatus = z.infer<typeof myQrStatusSchema>;
export type ClientQrScan = z.infer<typeof clientQrScanSchema>;
