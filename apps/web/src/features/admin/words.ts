// Подписи админки: действия журнала аудита словами и адреса разделов.
// Статусы магазина, даты и телефоны — из @rasrochka/texts (t.domain.orgStatus,
// formatDateTime, formatDate, formatPhoneE164).
import { t } from "@rasrochka/texts";
import { sectionById } from "@/access/sections";

/** «Подтвердил магазин»; неизвестное действие — как есть, без выдумок. */
export function actionLabel(action: string): string {
  return t.domain.auditAction[action] ?? action;
}

/** Разделы строятся из списка SECTIONS — у их адресов тип string (как в «Товарах»). */
export const ORGS_PATH: string = sectionById("admin-orgs").path;
export const AUDIT_PATH: string = sectionById("admin-audit").path;
export const PEOPLE_PATH: string = sectionById("admin-people").path;
