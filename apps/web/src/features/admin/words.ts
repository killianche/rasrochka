// Подписи админки: действия журнала аудита и статусы магазина словами.
import { sectionById } from "@/access/sections";
import type { OrgStatus } from "@/api/adapter";

export const ORG_STATUS_LABEL: Record<OrgStatus, string> = {
  pending: "На проверке",
  active: "Работает",
  suspended: "Приостановлен",
  blocked: "Заблокирован",
  rejected: "Заявка отклонена",
};

const ACTION_LABEL: Record<string, string> = {
  "org.register": "Зарегистрировал магазин",
  "org.approve": "Подтвердил магазин",
  "org.reject": "Отклонил заявку",
  "org.block": "Заблокировал магазин",
  "org.restore": "Вернул магазин",
  "admin.login": "Вошёл в админку",
};

/** «Подтвердил магазин»; неизвестное действие — как есть, без выдумок. */
export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action;
}

const dateTime = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));

/** «+7 (928) 111-22-33» из «+79281112233». */
export function prettyPhone(phone: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+7 (${m[1]}) ${m[2]}-${m[3]}-${m[4]}` : phone;
}

/** Разделы строятся из списка SECTIONS — у их адресов тип string (как в «Товарах»). */
export const ORGS_PATH: string = sectionById("admin-orgs").path;
export const AUDIT_PATH: string = sectionById("admin-audit").path;
