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

// ---------------------------------------------------------------- магазин: SMS (E1.7, D-134)

/** SMS-напоминания покупателям магазина: выбор владельца и сколько SMS в этом месяце. */
export const orgReminderSmsSchema = z.object({
  enabled: z.boolean(),
  /** Магазин ещё не выбирал — действует умолчание платформы (BUYER_REMINDERS.smsByDefault). */
  byDefault: z.boolean(),
  /** Отправлено SMS по договорам магазина с 1-го числа (бизнес-пояс). */
  smsThisMonth: z.int().min(0),
});

export const orgReminderSmsBodySchema = z.object({ enabled: z.boolean() });

export type OrgReminderSms = z.infer<typeof orgReminderSmsSchema>;

// ---------------------------------------------------------------- админка: журнал отправок

export const NOTIFICATION_CHANNELS = ["push", "sms"] as const;
export const NOTIFICATION_STATUSES = [
  "queued",
  "sent",
  "delivered",
  "read",
  "failed",
  "cancelled",
] as const;

export const adminNotificationsQuerySchema = z.object({
  channel: z.enum(NOTIFICATION_CHANNELS).optional(),
  status: z.enum(NOTIFICATION_STATUSES).optional(),
  orgId: z.uuid().optional(),
  before: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z\|[0-9a-f-]{36}$/)
    .refine((v) => !Number.isNaN(Date.parse(v.slice(0, v.indexOf("|")))))
    .optional()
    .meta({ description: "Курсор: «время|id» последней строки страницы" }),
});

/**
 * Строка журнала — только метаданные: код, канал, итог, магазин, время. Ни
 * текста, ни телефона, ни получателя (06 §5 «наблюдаемость», 152-ФЗ).
 */
export const adminNotificationSchema = z.object({
  id: z.uuid(),
  at: z.iso.datetime(),
  scheduledFor: z.iso.datetime(),
  sentAt: z.iso.datetime().nullable(),
  code: z.string(),
  channel: z.string(),
  status: z.enum(NOTIFICATION_STATUSES),
  /** Код причины (no_device, stale, muted…); ответ провайдера — «provider». */
  error: z.string().nullable(),
  attempts: z.int().min(0),
  org: z.object({ id: z.uuid(), name: z.string() }).nullable(),
});

export const adminNotificationListSchema = z.object({
  items: z.array(adminNotificationSchema),
  nextBefore: z.string().nullable(),
});

export const adminSmsUsageQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .meta({ description: "Месяц YYYY-MM; нет — текущий" }),
});

export const adminSmsUsageSchema = z.object({
  month: z.string(),
  total: z.int().min(0),
  items: z.array(
    z.object({
      org: z.object({ id: z.uuid(), name: z.string() }),
      sent: z.int().min(0),
      failed: z.int().min(0),
    }),
  ),
});

// ---------------------------------------------------------------- админка: праздники

export const holidaySchema = z.object({
  day: z.iso.date(),
  name: z.string().trim().min(2).max(80),
});

export const holidayListSchema = z.object({ items: z.array(holidaySchema) });

export const holidayParamsSchema = z.object({ day: z.iso.date() });

export type AdminNotification = z.infer<typeof adminNotificationSchema>;
export type Holiday = z.infer<typeof holidaySchema>;
