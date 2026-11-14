// Админка платформы (docs/12-api.md §5, docs/08 §3): обзор, магазины и их
// проверка, журнал аудита. Права: смотрят все роли платформы, решения по
// магазинам — superadmin и moderator (D-071).
import { REVIEW } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";
import { historyAlertSchema } from "./history";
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
  /**
   * Плитки обзора (цикл 11): по неделям ADMIN_OVERVIEW.weeks, последняя кончается
   * сегодня. Только счётчики и суммы — без имён, телефонов, паспортов.
   */
  weeks: z.array(
    z.object({
      from: z.iso.date(),
      to: z.iso.date(),
      newOrgs: z.int().min(0),
      /** Действующие договоры на конец недели. */
      activeContracts: z.int().min(0),
      /** Пришло денег: принято минус сторно, как «Касса». */
      receivedKop: z.int(),
      /** Наступившие платежи недели и сколько из них оплачено вовремя. */
      due: z.int().min(0),
      onTime: z.int().min(0),
    }),
  ),
  /** Запросы истории за сутки (E2.1, D-116): отказ по лимиту или много людей без договора. */
  historyAlerts: z.array(historyAlertSchema),
  /** «Это не я» (D-081) на договорах, ждущих подтверждения, — по всем магазинам. */
  disputes: z.array(
    z.object({
      orgId: z.uuid(),
      store: z.string(),
      number: z.string(),
      reason: z.string(),
      at: isoDateTime,
    }),
  ),
  /** Что сломалось за ADMIN_OVERVIEW.brokenDays дней. */
  broken: z.object({
    adminStepFailed: z.int().min(0),
    notificationsFailed: z.int().min(0),
    /** Сколько уведомлений вообще было: 0 — «отправок ещё не было», а не «всё хорошо». */
    notificationsSent: z.int().min(0),
    codesLocked: z.int().min(0),
  }),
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
  /**
   * Витрина (D-129, D-130): listed — товары магазина видны покупателям (флаг
   * площадки); trusted — новые товары видны до проверки.
   */
  showcase: z.object({ listed: z.boolean(), trusted: z.boolean() }),
  /** Сотрудники: роль, активен ли, последний вход (разбор цикла 8, П-1). */
  staff: z.array(
    z.object({
      phone: z.string(),
      name: z.string().nullable(),
      role: z.string(),
      status: z.string(),
      lastLoginAt: isoDateTime.nullable(),
    }),
  ),
  /** Приглашения, которые ещё не приняты. */
  invites: z.array(z.object({ phone: z.string(), role: z.string(), at: isoDateTime })),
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
  /** Начало кода действия: «admin.», «org.», «client.», «contract.» (разбор цикла 8, П-6). */
  action: z
    .string()
    .regex(/^[a-z_]{2,20}\.?[a-z_]{0,30}$/)
    .optional(),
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

// ---------------------------------------------------------------- «Люди» (03 1.20, цикл 8)

export const adminPeopleQuerySchema = z.object({
  /** Номер (+7 …, 8 …, 10 цифр) или часть ФИО; Ӏ = I = 1 = l. */
  q: z.string().trim().min(2).max(80),
});
export const adminPersonRowSchema = z.object({
  id: z.uuid(),
  lastName: z.string(),
  firstName: z.string(),
  middleName: z.string().nullable(),
  birthYear: z.int().nullable(),
  phones: z.array(z.string()),
  stores: z.int(),
  contracts: z.int(),
});
export const adminPeopleResponseSchema = z.object({
  kind: z.enum(["phone", "name"]),
  items: z.array(adminPersonRowSchema),
});
export const adminPersonSchema = adminPersonRowSchema
  .omit({ stores: true, contracts: true })
  .extend({
    hasApp: z.boolean(),
    stores: z.array(z.object({ orgId: z.uuid(), name: z.string(), since: z.iso.datetime() })),
    contracts: z.array(
      z.object({
        id: z.uuid(),
        number: z.string(),
        store: z.string(),
        status: z.string(),
        remainingKop: z.int(),
        overdueKop: z.int(),
        overdueDays: z.int(),
        createdAt: z.iso.datetime(),
        clientConfirmed: z.boolean(),
        clientDisputed: z.boolean(),
        delinquency: z.string(),
      }),
    ),
    logins: z.array(
      z.object({
        app: z.string(),
        at: z.iso.datetime(),
        lastUsedAt: z.iso.datetime(),
        revoked: z.boolean(),
        identityVerified: z.boolean(),
      }),
    ),
    /** Коды подтверждения из журнала — без самих кодов. */
    codes: z.array(
      z.object({
        phone: z.string(),
        purpose: z.string(),
        at: z.iso.datetime(),
        attempts: z.int(),
        state: z.enum(["used", "locked", "expired", "waiting"]),
      }),
    ),
  });
export type AdminPerson = z.infer<typeof adminPersonSchema>;

// ------------------------------------------------------------------ проверка витрины (E3.3, D-129)

/** Товар в очереди проверки: всё, что увидит покупатель, и магазин. */
export const adminModerationProductSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  priceKop: z.int(),
  attributes: z.array(z.object({ name: z.string(), value: z.string() })),
  category: z.string().nullable(),
  photos: z.array(z.object({ url: z.string(), thumbUrl: z.string() })),
  /** Уже виден покупателям (проверенный магазин) — проверка выборочная. */
  shown: z.boolean(),
  /** Причина прошлого отказа — товар исправили и прислали снова. */
  previousReason: z.string().nullable(),
  updatedAt: z.iso.datetime(),
  store: z.object({ id: z.uuid(), name: z.string(), trusted: z.boolean() }),
});

export const adminModerationQueueSchema = z.object({
  /** Всего товаров на проверке; в списке — первые MODERATION.queueLimit. */
  productsTotal: z.int(),
  products: z.array(adminModerationProductSchema),
  logos: z.array(
    z.object({
      orgId: z.uuid(),
      name: z.string(),
      /** Файл на проверке — его id уходит в решение. */
      fileId: z.uuid(),
      url: z.string(),
      /** Логотип, который покупатели видят сейчас. */
      currentUrl: z.string().nullable(),
    }),
  ),
});

export const adminModerationBodySchema = z
  .object({
    decision: z
      .enum(["approve", "reject"])
      .meta({ description: "approve — показать покупателям; reject — отклонить с причиной" }),
    reason: z
      .string()
      .trim()
      .max(REVIEW.reasonMax)
      .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars })
      .optional()
      .meta({ description: "Причина отказа — её увидит магазин" }),
  })
  .refine((b) => b.decision !== "reject" || (b.reason ?? "") !== "", {
    message: t.common.validation.reasonRequired,
    path: ["reason"],
  });

/** Товар: решение о том, что модератор видел — updatedAt из очереди (иначе 409). */
export const adminModerationProductBodySchema = adminModerationBodySchema.and(
  z.object({ seenAt: z.iso.datetime().meta({ description: "updatedAt товара из очереди" }) }),
);

/** Логотип: решение о том файле, что модератор видел — fileId из очереди (иначе 409). */
export const adminModerationLogoBodySchema = adminModerationBodySchema.and(
  z.object({ fileId: z.uuid().meta({ description: "fileId логотипа из очереди" }) }),
);

export const adminModerationResultSchema = z.object({
  status: z.enum(["listed", "rejected", "approved"]),
});

export type AdminModerationQueue = z.infer<typeof adminModerationQueueSchema>;
export type AdminModerationProduct = z.infer<typeof adminModerationProductSchema>;

export const adminOrgShowcaseBodySchema = z.object({
  listed: z.boolean().meta({ description: "true — товары магазина на витрине; false — скрыть" }),
});
