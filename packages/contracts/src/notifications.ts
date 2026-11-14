// Настройки уведомлений человека (D-131, `notification_prefs`): что он
// выключил сам. Нет строки — включено.
import { NOTIFICATION_PREF_CODES } from "@rasrochka/rules";
import { z } from "zod";

export const notificationPrefCodeSchema = z.enum(NOTIFICATION_PREF_CODES);

export const notificationPrefSchema = z.object({
  code: notificationPrefCodeSchema,
  enabled: z.boolean(),
});

export const notificationPrefsSchema = z.object({ items: z.array(notificationPrefSchema) });

export const notificationPrefParamsSchema = z.object({ code: notificationPrefCodeSchema });

export const notificationPrefBodySchema = z.object({ enabled: z.boolean() });

/** «Приложение открыто» (E1.7): сколько напоминаний отмечено прочитанными. */
export const notificationsOpenedSchema = z.object({ read: z.int().min(0) });

export type NotificationPref = z.infer<typeof notificationPrefSchema>;
