// Карта окон как данные для отрисовки: названия из каталога, дерево по
// родителю, меню по порядку, кто видит, откуда приходят.
import {
  type AppId,
  type MenuArea,
  menuOf,
  type OrgAction,
  rolesFor,
  SCREENS,
  type ScreenDef,
} from "@rasrochka/rules";
import { screenTitle, t } from "@rasrochka/texts";

const M = t.screens.map;

export const APPS: readonly AppId[] = ["client", "business", "web"];

export interface Node {
  app: AppId;
  key: string;
  title: string;
  path: string;
  marks: string[];
  /** Кому открыт пункт меню (только у пунктов меню). */
  rights: string | null;
  links: string[];
  incoming: string[];
  children: Node[];
}

export interface MenuItem {
  key: string;
  title: string;
  /** «вкладка внутри «Рассрочки»» — своего пункта нет. */
  inside: string | null;
  rights: string;
}

export interface AppMap {
  app: AppId;
  title: string;
  menus: { area: MenuArea; title: string; items: MenuItem[] }[];
  roots: Node[];
  /** Все окна по ключу — для переходов. */
  byKey: Map<string, Node>;
  edges: [string, string][];
}

type Screen = ScreenDef;

function rights(app: AppId, screen: Screen): string {
  if (app === "web" && screen.menu?.area === "admin") return M.adminOnly;
  return screen.action ? t.domain.rolesDative(rolesFor(screen.action as OrgAction)) : M.everyone;
}

function marks(screen: Screen): string[] {
  return [
    ...(screen.public ? [M.publicMark] : []),
    ...(screen.dev ? [M.devMark] : []),
    ...(screen.presentation === "modal" ? [M.modalMark] : []),
  ];
}

export function buildMap(app: AppId): AppMap {
  const screens = SCREENS[app] as Readonly<Record<string, Screen>>;
  const entries = Object.entries(screens);
  const title = (key: string) => screenTitle(screens[key] as Screen);
  const byKey = new Map<string, Node>();
  for (const [key, screen] of entries) {
    byKey.set(key, {
      app,
      key,
      title: title(key),
      path: screen.path,
      marks: marks(screen),
      rights: screen.menu ? rights(app, screen) : null,
      links: screen.links.filter((to) => to !== key),
      incoming: entries.filter(([k, s]) => k !== key && s.links.includes(key)).map(([k]) => k),
      children: [],
    });
  }
  // Дерево: сначала пункты меню по порядку, потом остальные — как в реестре.
  const areas: MenuArea[] = ["tabs", "cabinet", "admin"];
  const ordered = [
    ...areas.flatMap((area) => menuOf(screens, area)),
    ...entries.map(([k]) => k).filter((k) => !screens[k]?.menu),
  ];
  // Окно без пункта меню, куда не ведёт ни одно окно (и не открывается по
  // ссылке снаружи — public), — забытое или лишнее.
  for (const [key, screen] of entries) {
    const node = byKey.get(key) as Node;
    if (!screen.menu && !screen.dev && !screen.public && node.incoming.length === 0)
      node.marks.push(M.orphan);
  }
  const roots: Node[] = [];
  for (const key of ordered) {
    const node = byKey.get(key) as Node;
    const parent = screens[key]?.parent;
    const parentNode = parent ? byKey.get(parent) : undefined;
    (parentNode ? parentNode.children : roots).push(node);
  }
  const menus = areas
    .map((area) => ({
      area,
      title: M.menu[area],
      items: menuOf(screens, area).map((key) => {
        const screen = screens[key] as Screen;
        const inside = screen.menu?.inside;
        return {
          key,
          title: title(key),
          inside: inside ? M.inside(title(inside)) : null,
          rights: rights(app, screen),
        };
      }),
    }))
    .filter((m) => m.items.length > 0);
  const edges = [...byKey.values()].flatMap((n) =>
    n.links.map((to): [string, string] => [n.key, to]),
  );
  return { app, title: M.apps[app], menus, roots, byKey, edges };
}
