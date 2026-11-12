// Разделы веба и кто их видит (D-003, 03 §2, 08 §3). Один список — из него
// строятся и боковое меню, и маршруты, и проверка «Нет доступа» по адресу.
//
// Роли и кто что может — @rasrochka/rules (матрица «действие → роли», та же
// у сервера); раздел открывает действие из неё. Названия и пустые состояния —
// каталог текстов @rasrochka/texts (t.sections).

import {
  canOrg,
  canPlatform,
  type OrgAction,
  type OrgRole,
  type PlatformRole,
  rolesFor,
  SECTION_ICON,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ICON_BY_NAME, type LucideIcon } from "@/components/ui/icons";

export { ORG_ROLES, type OrgRole, PLATFORM_ROLES, type PlatformRole } from "@rasrochka/rules";

/** Названия ролей — из каталога текстов (одно на кабинет и админку). */
export const ORG_ROLE_LABEL: Record<OrgRole, string> = t.domain.role;
export const PLATFORM_ROLE_LABEL: Record<PlatformRole, string> = t.domain.platformRole;

export interface ActiveOrg {
  orgId: string;
  name: string;
  role: OrgRole;
}

/** Кто смотрит: роль платформы и выбранный магазин (из /v1/me). */
export interface Viewer {
  platformRole: PlatformRole | null;
  activeOrg: ActiveOrg | null;
}

export type SectionId =
  | "today"
  | "calculator"
  | "contracts"
  | "cash"
  | "requests"
  | "products"
  | "clients"
  | "tariffs"
  | "staff"
  | "reports"
  | "admin-overview"
  | "admin-orgs"
  | "admin-people"
  | "admin-notifications"
  | "admin-audit";

export interface Section {
  id: SectionId;
  area: "cabinet" | "admin";
  path: string;
  title: string;
  /** Подпись в нижней панели телефона, если title не помещается. */
  shortTitle?: string;
  icon: LucideIcon;
  /** Честное пустое состояние: что здесь появится. */
  empty: { title: string; text: string };
  /**
   * Раздела ещё нет (будущий этап плана): в меню — метка «скоро», на странице —
   * что появится и где работать сейчас, а не «пока нет», будто раздел готов.
   * Адрес раздела уже настоящий — закладки и ссылки не сломаются.
   */
  soon?: string;
  /** Действие из матрицы прав, которое открывает раздел; для админки — «admin.view». */
  action?: OrgAction;
  /**
   * Раздел живёт вкладкой внутри другого (11.11.2026: «Клиенты» — во «Рассрочках»):
   * своего пункта меню нет, пункт родителя подсвечен и на его адресах.
   */
  inside?: SectionId;
}

type Texts = (typeof t.sections)[SectionId];

/** Раздел из каталога текстов: название, «скоро», пустое состояние. */
function section(
  id: SectionId,
  area: Section["area"],
  path: string,
  action?: OrgAction,
  inside?: SectionId,
): Section {
  // Иконка раздела — из общей карты packages/rules (та же у приложений).
  const icon = ICON_BY_NAME[SECTION_ICON[id]];
  const text: Texts = t.sections[id];
  return {
    id,
    area,
    path,
    icon,
    title: text.title,
    empty: text.empty,
    ...("shortTitle" in text ? { shortTitle: text.shortTitle } : {}),
    ...("soon" in text ? { soon: text.soon } : {}),
    ...(action ? { action } : {}),
    ...(inside ? { inside } : {}),
  };
}

export const SECTIONS: readonly Section[] = [
  section("today", "cabinet", "/today", "today.view"),
  section("calculator", "cabinet", "/calculator", "tariffs.view"),
  section("contracts", "cabinet", "/contracts", "contracts.view"),
  // У прилавка: «Сегодня», калькулятор, договоры — первые три (нижняя панель телефона).
  // «Клиенты» — вкладка «Рассрочек» (просьба владельца 11.11.2026): у человека
  // бывает несколько рассрочек, а раздел в меню один.
  section("clients", "cabinet", "/clients", "clients.view", "contracts"),
  section("cash", "cabinet", "/cash", "cash.view"),
  // Заявки покупателей с витрины (D-105, D-107): счётчик необработанных у пункта.
  section("requests", "cabinet", "/requests", "requests.view"),
  section("products", "cabinet", "/products", "products.view"),
  section("tariffs", "cabinet", "/tariffs", "tariffs.manage"),
  section("staff", "cabinet", "/staff", "staff.manage"),
  section("reports", "cabinet", "/reports", "reports.view"),
  section("admin-overview", "admin", "/admin"),
  section("admin-orgs", "admin", "/admin/orgs"),
  section("admin-people", "admin", "/admin/people"),
  section("admin-notifications", "admin", "/admin/notifications"),
  section("admin-audit", "admin", "/admin/audit"),
];

/** Роли магазина, которым открыт раздел (из матрицы прав). */
export function sectionRoles(section: Section): readonly OrgRole[] {
  return section.action ? rolesFor(section.action) : [];
}

export function sectionById(id: SectionId): Section {
  const section = SECTIONS.find((s) => s.id === id);
  if (!section) throw new Error(`no section ${id}`);
  return section;
}

export function canAccess(viewer: Viewer, id: SectionId): boolean {
  const section = sectionById(id);
  if (section.area === "admin") return canPlatform(viewer.platformRole, "admin.view");
  return section.action !== undefined && canOrg(viewer.activeOrg?.role, section.action);
}

/** Адрес раздела и его вкладок-разделов: пункт меню подсвечен на всех. */
export function sectionPaths(id: SectionId): string[] {
  return [sectionById(id).path, ...SECTIONS.filter((s) => s.inside === id).map((s) => s.path)];
}

/** Открыт ли адрес внутри раздела (сам раздел или его вкладка). */
export function isInSection(id: SectionId, pathname: string): boolean {
  return sectionPaths(id).some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function visibleSections(viewer: Viewer): { cabinet: Section[]; admin: Section[] } {
  // Вкладка чужого раздела — без своего пункта, если родитель открыт этой роли.
  const allowed = SECTIONS.filter(
    (s) => canAccess(viewer, s.id) && !(s.inside && canAccess(viewer, s.inside)),
  );
  return {
    cabinet: allowed.filter((s) => s.area === "cabinet"),
    admin: allowed.filter((s) => s.area === "admin"),
  };
}

/**
 * Куда вести после входа: первый доступный готовый раздел (не «скоро»);
 * кабинет магазина — раньше админки.
 */
export function homePath(viewer: Viewer): string | null {
  const { cabinet, admin } = visibleSections(viewer);
  const ready = (list: Section[]) => list.find((s) => s.soon === undefined);
  return (ready(cabinet) ?? ready(admin) ?? cabinet[0] ?? admin[0])?.path ?? null;
}

/** Кому из сотрудников магазина открыт раздел — «владельцу и продавцу». */
export function rolesText(roles: readonly OrgRole[]): string {
  return t.domain.rolesDative(roles);
}
