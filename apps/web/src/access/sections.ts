// Разделы веба и кто их видит (D-003, 03 §2, 08 §3). Один список — из него
// строятся и боковое меню, и маршруты, и проверка «Нет доступа» по адресу.
//
// Роли магазина — org_members.role: owner (владелец), manager (продавец),
// cashier (кассир), viewer (наблюдатель). Админ платформы — users.platform_role
// не пусто (superadmin, moderator, support, finance). Матрицы по ролям
// платформы в документах пока нет, поэтому любая роль платформы видит всю
// админку фазы 0; права на действия проверяет сервер.
import {
  Bell,
  Calculator,
  CalendarDays,
  ChartColumn,
  FileText,
  IdCard,
  LayoutDashboard,
  type LucideIcon,
  Package,
  ScrollText,
  Store,
  Tags,
  UserSearch,
  Users,
} from "lucide-react";

export const ORG_ROLES = ["owner", "manager", "cashier", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];
export const PLATFORM_ROLES = ["superadmin", "moderator", "support", "finance"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Владелец",
  manager: "Продавец",
  cashier: "Кассир",
  viewer: "Наблюдатель",
};

export const PLATFORM_ROLE_LABEL: Record<PlatformRole, string> = {
  superadmin: "Администратор платформы",
  moderator: "Модератор платформы",
  support: "Поддержка платформы",
  finance: "Финансы платформы",
};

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
  /** Роли магазина с доступом; для админки не используется. */
  roles?: readonly OrgRole[];
}

const EVERY_ROLE = ORG_ROLES;
const OWNER_ONLY: readonly OrgRole[] = ["owner"];

export const SECTIONS: readonly Section[] = [
  {
    id: "today",
    area: "cabinet",
    path: "/today",
    title: "Сегодня",
    icon: CalendarDays,
    roles: EVERY_ROLE,
    soon: "Платежи на сегодня, просрочка и сообщения клиентов об оплате появятся вместе с договорами.",
    empty: {
      title: "На сегодня ничего нет",
      text: "Здесь появятся платежи, которые ждём сегодня, просрочка и сообщения клиентов об оплате.",
    },
  },
  {
    id: "calculator",
    area: "cabinet",
    path: "/calculator",
    title: "Калькулятор",
    icon: Calculator,
    roles: EVERY_ROLE,
    empty: {
      title: "Калькулятор",
      text: "Цена товара → платёж в месяц по условиям магазина.",
    },
  },
  {
    id: "contracts",
    area: "cabinet",
    path: "/contracts",
    title: "Договоры",
    icon: FileText,
    roles: EVERY_ROLE,
    soon: "Оформление договора, график платежей и приём оплат — следующие этапы. Пока посчитайте платёж в калькуляторе.",
    empty: {
      title: "Договоров пока нет",
      text: "Здесь появятся договоры рассрочки, оформленные в магазине: остаток, следующий платёж и статус.",
    },
  },
  {
    id: "products",
    area: "cabinet",
    path: "/products",
    title: "Товары",
    icon: Package,
    roles: EVERY_ROLE,
    empty: {
      title: "Товаров пока нет",
      text: "Добавьте товар — платёж в месяц по вашим условиям посчитается сам.",
    },
  },
  {
    id: "clients",
    area: "cabinet",
    path: "/clients",
    title: "Клиенты",
    icon: Users,
    roles: EVERY_ROLE,
    soon: "Карточки покупателей с поиском по ФИО и телефону появятся следующим этапом, вместе с оформлением договора.",
    empty: {
      title: "Клиентов пока нет",
      text: "Здесь появятся покупатели, с которыми магазин оформил рассрочку. Искать можно будет по ФИО, телефону и номеру договора.",
    },
  },
  {
    id: "tariffs",
    area: "cabinet",
    path: "/tariffs",
    title: "Условия рассрочки",
    shortTitle: "Условия",
    icon: Tags,
    roles: OWNER_ONLY,
    empty: {
      title: "Условий пока нет",
      text: "Задайте сроки и наценку один раз — платёж в месяц для любого товара посчитается сам.",
    },
  },
  {
    id: "staff",
    area: "cabinet",
    path: "/staff",
    title: "Сотрудники",
    icon: IdCard,
    roles: OWNER_ONLY,
    soon: "Приглашать продавцов и кассиров по номеру можно будет после договоров и платежей.",
    empty: {
      title: "Сотрудников пока нет",
      text: "Здесь появятся продавцы и кассиры, которых вы пригласите по номеру телефона.",
    },
  },
  {
    id: "reports",
    area: "cabinet",
    path: "/reports",
    title: "Отчёты",
    icon: ChartColumn,
    roles: EVERY_ROLE,
    soon: "Портфель, поступления и просрочка появятся, когда в магазине будут договоры.",
    empty: {
      title: "Отчётов пока нет",
      text: "Здесь появятся портфель, поступления и просрочка по срокам — когда в магазине будут договоры.",
    },
  },
  {
    id: "admin-overview",
    area: "admin",
    path: "/admin",
    title: "Обзор",
    icon: LayoutDashboard,
    empty: {
      title: "Обзор",
      text: "Сколько заявок на проверке и сколько магазинов работает.",
    },
  },
  {
    id: "admin-orgs",
    area: "admin",
    path: "/admin/orgs",
    title: "Магазины",
    icon: Store,
    empty: {
      title: "Заявок на проверку нет",
      text: "Здесь появятся магазины, которые зарегистрировались и ждут проверки.",
    },
  },
  {
    id: "admin-people",
    area: "admin",
    path: "/admin/people",
    title: "Поиск людей",
    icon: UserSearch,
    soon: "Поиск человека по телефону, ФИО или номеру договора с записью в аудит появится вместе с разделом «Клиенты».",
    empty: {
      title: "Здесь будет поиск людей",
      text: "Найти человека можно будет по телефону, ФИО или номеру договора. Каждый поиск записывается в аудит.",
    },
  },
  {
    id: "admin-notifications",
    area: "admin",
    path: "/admin/notifications",
    title: "Журнал уведомлений",
    icon: Bell,
    soon: "Журнал push и SMS появится вместе с напоминаниями клиентам.",
    empty: {
      title: "Отправок пока нет",
      text: "Здесь появятся отправленные push и SMS: кому, когда, доставлено ли и сколько стоило.",
    },
  },
  {
    id: "admin-audit",
    area: "admin",
    path: "/admin/audit",
    title: "Аудит",
    icon: ScrollText,
    empty: {
      title: "Записей пока нет",
      text: "Здесь появятся действия сотрудников и администраторов: кто, что и когда изменил.",
    },
  },
];

export function sectionById(id: SectionId): Section {
  const section = SECTIONS.find((s) => s.id === id);
  if (!section) throw new Error(`Нет раздела ${id}`);
  return section;
}

export function canAccess(viewer: Viewer, id: SectionId): boolean {
  const section = sectionById(id);
  if (section.area === "admin") return viewer.platformRole !== null;
  const role = viewer.activeOrg?.role;
  return role !== undefined && (section.roles ?? []).includes(role);
}

export function visibleSections(viewer: Viewer): { cabinet: Section[]; admin: Section[] } {
  const allowed = SECTIONS.filter((s) => canAccess(viewer, s.id));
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

const ROLE_DATIVE: Record<OrgRole, string> = {
  owner: "владельцу",
  manager: "продавцу",
  cashier: "кассиру",
  viewer: "наблюдателю",
};

/** Кому из сотрудников магазина открыт раздел — «владельцу и продавцу». */
export function rolesText(roles: readonly OrgRole[]): string {
  const names = roles.map((r) => ROLE_DATIVE[r]);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} и ${names.at(-1)}`;
}
