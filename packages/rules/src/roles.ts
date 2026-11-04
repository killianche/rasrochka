// Роли (03 §2, D-003). Единственное место, где они перечислены: схема базы
// проверяет те же значения (0000_init.sql, check), это сверяет тест API
// test/rules-sync.test.ts.

/** Роли сотрудника магазина — org_members.role. */
export const ORG_ROLES = ["owner", "manager", "cashier", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Роли платформы — users.platform_role. */
export const PLATFORM_ROLES = ["superadmin", "moderator", "support", "finance"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/** Статусы магазина — orgs.status (D-070). */
export const ORG_STATUSES = ["pending", "active", "suspended", "blocked", "rejected"] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];
