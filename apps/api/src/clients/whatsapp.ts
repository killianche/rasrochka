// WhatsApp клиента (D-101): номер, который вписал ЭТОТ магазин
// (org_clients.whatsapp, 0052). Одним запросом на экран — без N+1. Чужие
// магазины не видны: RLS org_clients_business_read и явное условие по
// текущему магазину. Пишет только функция базы org_client_set_whatsapp.
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import { normalizePhone } from "../auth/phone";
import type { DbTx } from "../db/client";
import { ApiError } from "../http/errors";
import { uuidArray } from "./marks";

/** Номер WhatsApp из тела запроса: пусто или null — нет номера; иначе +79XXXXXXXXX. */
export function whatsappOf(raw: string | null | undefined, field = "body.whatsapp"): string | null {
  if (raw === null || raw === undefined || raw.trim() === "") return null;
  const phone = normalizePhone(raw);
  if (phone === null) {
    throw new ApiError(400, "whatsapp.invalid", t.api.persons.whatsappInvalid, [
      { field, message: t.api.auth.phoneFieldHint },
    ]);
  }
  return phone;
}

/** WhatsApp людей в текущем магазине: id человека → номер (без номера — нет в карте). */
export async function loadWhatsapps(
  tx: DbTx,
  personIds: readonly string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (personIds.length === 0) return out;
  const { rows } = await tx.execute<{ person_id: string; whatsapp: string }>(sql`
    select c.person_id, c.whatsapp
      from public.org_clients c
     where c.org_id = public.app_org()
       and c.whatsapp is not null
       and c.person_id = any(${uuidArray(personIds)}::uuid[])`);
  for (const r of rows) out.set(String(r.person_id), String(r.whatsapp));
  return out;
}

/** WhatsApp покупателя договора в текущем магазине: id договора → номер. */
export async function loadContractWhatsapps(
  tx: DbTx,
  contractIds: readonly string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (contractIds.length === 0) return out;
  const { rows } = await tx.execute<{ id: string; whatsapp: string }>(sql`
    select k.id, c.whatsapp
      from public.contracts k
      join public.org_clients c on c.org_id = k.org_id and c.person_id = k.person_id
     where k.org_id = public.app_org()
       and c.whatsapp is not null
       and k.id = any(${uuidArray(contractIds)}::uuid[])`);
  for (const r of rows) out.set(String(r.id), String(r.whatsapp));
  return out;
}
