// Разделы веба и кто их видит (D-003, 03 §2, 08 §3). Один список — из него
// строятся и боковое меню, и маршруты, и проверка «Нет доступа» по адресу.
//
// Какие разделы, их порядок, адрес, право и «вкладка внутри» — карта окон
// (D-115, WEB_SCREENS в packages/rules/src/screens/web.ts): раздел — окно с
// пунктом меню. Роли и кто что может — @rasrochka/rules (матрица «действие →
// роли», та же у сервера). Названия и пустые состояния — каталог текстов
// @rasrochka/texts (t.sections).

import {
  canOrg,
  canPlatform,
  MENU_GROUPS,
  type MenuGroup,
  menuOf,
  type OrgAction,
  type OrgRole,
  type PlatformRole,
  rolesFor,
  SECTION_ICON,
  WEB_SCREENS,
  type WebSection,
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

/** Раздел — окно веба с пунктом меню (карта окон). */
export type SectionId = WebSection;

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
   * Раздел живёт вкладкой внутри другого (11.11.2026; с D-132 «Все клиенты» —
   * вкладка раздела «Покупатели» рядом с «Рассрочками»): своего пункта меню нет,
   * пункт родителя подсвечен и на его адресах.
   */
  inside?: SectionId;
  /** Группа меню кабинета (D-132): «Главное», «Деньги», «Настройки». */
  group?: MenuGroup;
}

type Texts = (typeof t.sections)[SectionId];

/** Раздел из карты окон и каталога текстов: адрес, право, название, «скоро». */
function section(id: SectionId): Section {
  const screen: {
    path: string;
    action?: OrgAction;
    menu: { area: "tabs" | Section["area"]; inside?: string; group?: MenuGroup };
  } = WEB_SCREENS[id];
  const area = screen.menu.area;
  if (area === "tabs") throw new Error(`section ${id}: tabs are for apps`);
  // Иконка раздела — из общей карты packages/rules (та же у приложений).
  const icon = ICON_BY_NAME[SECTION_ICON[id]];
  const text: Texts = t.sections[id];
  const inside = screen.menu.inside as SectionId | undefined;
  return {
    id,
    area,
    path: screen.path,
    icon,
    title: text.title,
    empty: text.empty,
    ...("shortTitle" in text ? { shortTitle: text.shortTitle } : {}),
    ...("soon" in text ? { soon: String(text.soon) } : {}),
    ...(screen.action ? { action: screen.action } : {}),
    ...(inside ? { inside } : {}),
    ...(screen.menu.group ? { group: screen.menu.group } : {}),
  };
}

// Порядок — order в карте окон: «Сегодня», «Заявки», «Покупатели» — первые три
// (нижняя панель телефона, D-132); «Все клиенты» — вкладка «Покупателей» (inside).
export const SECTIONS: readonly Section[] = [
  ...menuOf(WEB_SCREENS, "cabinet"),
  ...menuOf(WEB_SCREENS, "admin"),
].map((id) => section(id as SectionId));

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

export interface SectionGroup {
  id: MenuGroup | "platform";
  /** Подпись группы; у админки — только когда рядом есть кабинет. */
  label: string | undefined;
  sections: Section[];
}

/**
 * Меню по группам (D-132): кабинет — «Главное», «Деньги», «Настройки» в порядке
 * MENU_GROUPS (группа из карты окон), пустые не показываем; админка — своей
 * группой «Платформа» в конце.
 */
export function sectionGroups(cabinet: Section[], admin: Section[]): SectionGroup[] {
  const groups: SectionGroup[] = MENU_GROUPS.map((id) => ({
    id,
    label: t.shell.nav.groups[id],
    sections: cabinet.filter((s) => (s.group ?? "main") === id),
  }));
  groups.push({
    id: "platform",
    label: cabinet.length > 0 ? t.shell.nav.groupPlatform : undefined,
    sections: admin,
  });
  return groups.filter((g) => g.sections.length > 0);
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
