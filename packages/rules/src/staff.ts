// Сотрудники магазина (E1.8, 03 1.3, 08 §2.2 «Сотрудники», D-082). Кто кого
// приглашает, меняет и отключает — право staff.manage (permissions.ts); здесь —
// какие роли можно дать, сроки и лимиты. База читает то же через
// app_rule('staff.…') (sql.ts).
//
//   «Пусть продавец тоже приглашает кассиров» → ORG_ACTIONS["staff.manage"]: добавить "manager"
//   «Приглашение живёт неделю»               → STAFF.inviteTtlHours: 168
import type { OrgRole } from "./roles";

/** Роли, которые даёт приглашение и смена роли в кабинете. Владельца — нет (D-082). */
export const STAFF_INVITABLE_ROLES = [
  "manager",
  "cashier",
  "viewer",
] as const satisfies readonly OrgRole[];
export type StaffInvitableRole = (typeof STAFF_INVITABLE_ROLES)[number];

/** Статусы приглашения — org_invites.status (0025). */
export const STAFF_INVITE_STATUSES = ["pending", "accepted", "declined", "revoked"] as const;
export type StaffInviteStatus = (typeof STAFF_INVITE_STATUSES)[number];

export const STAFF = {
  invitableRoles: STAFF_INVITABLE_ROLES,
  /** Роль по умолчанию в форме приглашения. */
  defaultRole: "manager" as StaffInvitableRole,
  /** Приглашение действует часов; потом — пригласить заново. */
  inviteTtlHours: 72,
  /** Приглашений от магазина за бизнес-сутки (защита от рассылки по чужим номерам). */
  invitesPerDay: 20,
  /**
   * Сделать кого-то владельцем (D-082): в кабинете нельзя — только через
   * поддержку платформы, со звонком действующему владельцу. "never" — нельзя вовсе.
   */
  ownerPromotion: "platform" as "platform" | "never",
  /**
   * Понизить или отключить другого владельца (ревью безопасности E1.8, В2):
   * тоже только через поддержку — иначе украденная сессия одного владельца
   * выгоняет остальных. "cabinet" — разрешить в кабинете.
   */
  ownerDemotion: "platform" as "platform" | "cabinet",
  /** Действующих владельцев в магазине не меньше: последнего нельзя понизить или отключить. */
  minOwners: 1,
  /**
   * Что показать о роли в «Сотрудниках»: действия из ORG_ACTIONS, которые
   * отличают роли друг от друга (полный список — матрица прав).
   */
  roleSummaryActions: [
    "contracts.create",
    "payments.accept",
    "payments.reverse",
    "clients.passportReveal",
    "tariffs.manage",
    "staff.manage",
  ] as const,
} as const;
