// «Можно ли» для экранов — по матрице прав и таблице статусов магазина из
// @rasrochka/rules, той же, что проверяет сервер. Экран не сравнивает роли
// сам: `const canEdit = useCan("products.edit")`.
import {
  canOrg,
  canPlatform,
  ORG_ACTION_NEEDS,
  type OrgAction,
  type OrgStatus,
  orgCan,
  type PlatformAction,
} from "@rasrochka/rules";
import type { Me } from "@/api/adapter";
import { useMe } from "@/features/shell/me-context";

/** Статус выбранного магазина; нет сведений — как «работает» (решает сервер). */
export function activeOrgStatus(me: Me): OrgStatus {
  return me.orgs.find((o) => o.orgId === me.activeOrg?.orgId)?.status ?? "active";
}

/** Роль позволяет действие (статус магазина не учитывается). */
export function roleCan(me: Me, action: OrgAction): boolean {
  return canOrg(me.activeOrg?.role, action);
}

/** Роль позволяет, и статус магазина позволяет (только чтение, блок). */
export function can(me: Me, action: OrgAction): boolean {
  return roleCan(me, action) && orgCan(activeOrgStatus(me), ORG_ACTION_NEEDS[action]);
}

export function canAdmin(me: Me, action: PlatformAction): boolean {
  return canPlatform(me.platformRole, action);
}

export const useCan = (action: OrgAction): boolean => can(useMe(), action);
export const useRoleCan = (action: OrgAction): boolean => roleCan(useMe(), action);
export const useCanAdmin = (action: PlatformAction): boolean => canAdmin(useMe(), action);
/** Магазин можно менять (не «только для чтения»). */
export const useOrgWritable = (): boolean => orgCan(activeOrgStatus(useMe()), "write");
