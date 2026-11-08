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

/**
 * Подряд идущие одинаковые события одного человека в одном магазине — одной
 * группой (цикл 11, Б-4): журнал не тонет в собственных входах админа. Порядок
 * сохраняется; событие с причиной не склеивается — причину читают.
 */
export function groupAudit<
  T extends {
    action: string;
    actor: { phone: string | null };
    org?: { id: string } | null;
    meta: Record<string, unknown>;
  },
>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (const item of items) {
    const last = out.at(-1);
    const head = last?.[0];
    const same =
      head !== undefined &&
      head.action === item.action &&
      head.actor.phone === item.actor.phone &&
      (head.org?.id ?? null) === (item.org?.id ?? null) &&
      typeof item.meta.reason !== "string" &&
      typeof head.meta.reason !== "string";
    if (same && last) last.push(item);
    else out.push([item]);
  }
  return out;
}
