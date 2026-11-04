// «Сотрудники» (E1.8, D-082): список, приглашение по номеру, смена роли,
// отключение; приглашённый — «Принять» / «Отказаться». Роли и лимиты — из
// packages/rules (STAFF, ORG_ROLES); номер в списке — со скрытыми средними цифрами.
import { DISPLAY_NAME, ORG_ROLES, STAFF_INVITABLE_ROLES } from "@rasrochka/rules";
import { z } from "zod";

const isoDateTime = z.iso.datetime();

export const staffMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string().nullable(),
  /** «+7 (928) •••-••-22». */
  phoneMasked: z.string(),
  role: z.enum(ORG_ROLES),
  status: z.enum(["invited", "active", "disabled"]),
  since: isoDateTime,
  isMe: z.boolean(),
});

export const staffInviteSchema = z.object({
  id: z.uuid(),
  phoneMasked: z.string(),
  role: z.enum(ORG_ROLES),
  name: z.string().nullable(),
  createdAt: isoDateTime,
  expiresAt: isoDateTime,
  invitedByName: z.string().nullable(),
});

export const staffResponseSchema = z.object({
  members: z.array(staffMemberSchema),
  invites: z.array(staffInviteSchema),
});

export const staffInviteBodySchema = z.object({
  phone: z
    .string()
    .min(1)
    .max(32)
    .meta({ description: "Мобильный номер в любой записи: +7 928 …, 8 928 …" }),
  role: z.enum(STAFF_INVITABLE_ROLES),
  // Без управляющих и невидимых символов (направление письма и т. п.): имя видят
  // касса и журнал других магазинов (ревью безопасности E1.8, М3).
  name: z
    .string()
    .trim()
    .min(DISPLAY_NAME.min)
    .max(DISPLAY_NAME.max)
    .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v))
    .nullable()
    .optional(),
});
export const staffInviteResponseSchema = z.object({
  id: z.uuid(),
  /** Этот номер уже ждал ответа — то же приглашение, новая роль и срок. */
  again: z.boolean(),
});

export const staffUserParamsSchema = z.object({ userId: z.uuid() });
export const staffInviteParamsSchema = z.object({ id: z.uuid() });
export const staffRoleBodySchema = z.object({ role: z.enum(STAFF_INVITABLE_ROLES) });
export const okResponseSchema = z.object({ ok: z.literal(true) });

export const myInviteSchema = z.object({
  id: z.uuid(),
  orgId: z.uuid(),
  orgName: z.string(),
  role: z.enum(ORG_ROLES),
  invitedByName: z.string().nullable(),
  expiresAt: isoDateTime,
});
export const myInvitesResponseSchema = z.object({ items: z.array(myInviteSchema) });
export const inviteAnswerResponseSchema = z.object({ orgId: z.uuid(), already: z.boolean() });
