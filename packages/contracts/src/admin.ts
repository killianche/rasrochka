// Админка платформы (docs/12-api.md §5, docs/08 §3): обзор, магазины и их
// проверка, журнал аудита. Права: смотрят все роли платформы, решения по
// магазинам — superadmin и moderator (D-071).
import { REVIEW } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";
import { orgKindSchema, orgStatusSchema } from "./orgs";

const isoDateTime = z.iso.datetime();
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

export const adminOverviewSchema = z.object({
  orgs: z.object({
    pending: z.int(),
    active: z.int(),
    suspended: z.int(),
    blocked: z.int(),
    rejected: z.int(),
  }),
  /** Самая давняя заявка на проверке — сколько она ждёт. */
  oldestPendingAt: isoDateTime.nullable(),
});

export const ADMIN_ORG_FILTERS = ["pending", "all", "active", "blocked", "rejected"] as const;

export const adminOrgsQuerySchema = z.object({
  filter: z.enum(ADMIN_ORG_FILTERS).default("pending"),
  q: z.string().trim().max(120).optional().meta({ description: "Название или ИНН" }),
});

const ownerSchema = z.object({
  userId: z.uuid(),
  phone: z.string(),
  displayName: z.string().nullable(),
});

export const adminOrgListItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: orgKindSchema,
  status: orgStatusSchema,
  inn: z.string().nullable(),
  address: z.string().nullable(),
  createdAt: isoDateTime,
  owner: ownerSchema.nullable(),
});

export const adminOrgListSchema = z.object({ items: z.array(adminOrgListItemSchema) });

export const adminOrgHistoryItemSchema = z.object({
  at: isoDateTime,
  action: z.string(),
  actorPhone: z.string().nullable(),
  /** Имя автора, если есть (М-6): «Ахмед Оздоев», иначе — номер. */
  actorName: z.string().nullable(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string().nullable(),
});

export const adminOrgSchema = adminOrgListItemSchema.extend({
  phone: z.string().nullable(),
  reviewNote: z.string().nullable(),
  reviewedAt: isoDateTime.nullable(),
  verifiedAt: isoDateTime.nullable(),
  counts: z.object({ staff: z.int(), products: z.int(), tariffs: z.int() }),
  /** Другие магазины с тем же ИНН, заблокированные или отклонённые: повторная заявка? */
  innMatches: z.array(z.object({ id: z.uuid(), name: z.string(), status: orgStatusSchema })),
  history: z.array(adminOrgHistoryItemSchema),
});

export const ADMIN_ORG_ACTIONS = ["approve", "reject", "block", "restore"] as const;

export const adminOrgReviewBodySchema = z
  .object({
    action: z.enum(ADMIN_ORG_ACTIONS).meta({
      description:
        "approve — подтвердить; reject — отклонить (с причиной); block — заблокировать (с причиной); restore — вернуть",
    }),
    reason: z
      .string()
      .trim()
      .max(REVIEW.reasonMax)
      .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars })
      .optional()
      .meta({ description: "Причина — её увидит владелец магазина" }),
  })
  .refine((b) => !(b.action === "reject" || b.action === "block") || (b.reason ?? "") !== "", {
    message: t.common.validation.reasonRequired,
    path: ["reason"],
  });

export const adminAuditQuerySchema = z.object({
  orgId: z.uuid().optional(),
  before: z.coerce.number().int().positive().optional().meta({
    description: "Курсор: id записи, раньше которой показать",
  }),
});

export const adminAuditItemSchema = z.object({
  id: z.int(),
  at: isoDateTime,
  action: z.string(),
  entity: z.string(),
  entityId: z.uuid().nullable(),
  actor: z.object({
    phone: z.string().nullable(),
    displayName: z.string().nullable(),
    platformRole: z.string().nullable(),
  }),
  org: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  meta: z.record(z.string(), z.unknown()),
});

export const adminAuditListSchema = z.object({
  items: z.array(adminAuditItemSchema),
  nextBefore: z.int().nullable(),
});

export type AdminOrg = z.infer<typeof adminOrgSchema>;
export type AdminOrgListItem = z.infer<typeof adminOrgListItemSchema>;
export type AdminAuditItem = z.infer<typeof adminAuditItemSchema>;
