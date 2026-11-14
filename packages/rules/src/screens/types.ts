// Карта окон (D-115): какие окна есть у приложения, где они во вкладках или
// меню, кто их видит и куда из них можно перейти. Один источник для вкладок,
// меню кабинета, маршрутов веба, ссылок и карты docs/site-map.md.
//
// Адрес — шаблон как у TanStack Router: «/contract/$id». У Expo Router тот же
// адрес даёт файл app/contract/[id].tsx (или app/contract/[id]/index.tsx);
// группы «(tabs)» в адрес не входят. Проверку «файл ↔ окно» делает
// packages/site-map (pnpm check).

import type { OrgAction } from "../permissions";

export type AppId = "client" | "business" | "web";

/**
 * Блок окна (фаза 2): id — или группа (сетка, общая рамка) со своими блоками
 * по порядку. Реестр хранит порядок и наличие; когда блок виден (есть
 * просрочка, есть право) — решает код блока рядом с ним, по id. Название для
 * карты — t.screens.blocks.<приложение>.<окно>.<id>.
 */
export type ScreenBlock = string | { readonly id: string; readonly blocks: readonly string[] };

/** Где пункт окна: вкладки приложения, меню кабинета магазина или админки. */
export type MenuArea = "tabs" | "cabinet" | "admin";

/**
 * Группа пунктов меню кабинета (D-132, голос владельца 14.11.2026): главное —
 * сверху и крупнее, деньги, настройки. Порядок групп — MENU_GROUPS; подпись —
 * t.shell.nav.groups.<группа>.
 */
export const MENU_GROUPS = ["main", "money", "settings"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

export interface ScreenDef<K extends string = string> {
  /** Адрес-шаблон: «/contract/$id». */
  path: string;
  /** Путь к названию в каталоге текстов (@rasrochka/texts): «buyer.tabs.home». */
  title: string;
  /** Окно, из которого это открывается обычно (для дерева карты). */
  parent?: K;
  /**
   * Пункт во вкладках или меню; order — место (меньше — раньше). inside — окно
   * живёт вкладкой внутри другого: своего пункта нет, подсвечен пункт родителя.
   * group — группа меню кабинета (у вкладок приложений и админки её нет).
   */
  menu?: { area: MenuArea; order: number; inside?: K; group?: MenuGroup };
  /** Действие из матрицы прав, которое открывает окно. */
  action?: OrgAction;
  /** Куда из окна можно перейти (ключи окон того же приложения). */
  links: readonly K[];
  /**
   * Блоки окна сверху вниз. Переставить, убрать или вернуть блок — одна
   * строка здесь; код окна рисует блоки по этому списку (renderBlocks).
   */
  blocks?: readonly ScreenBlock[];
  /** Окно открывается поверх (шторка, модальное). */
  presentation?: "modal";
  /** Служебное окно: витрина компонентов, вход по ссылке — только демо-сборка. */
  dev?: true;
  /** Открывается без входа. */
  public?: true;
}

export type ScreenMap = Readonly<Record<string, ScreenDef>>;

/**
 * Реестр окон приложения. Ключи окон — из самого реестра: ссылка на окно,
 * которого нет, не соберётся.
 */
export function defineScreens<
  const S extends { [K in keyof S]: ScreenDef<Extract<keyof S, string>> },
>(screens: S): S {
  return screens;
}

/** Имена параметров адреса: «/contracts/$contractId/change/$screen» → contractId | screen. */
export type ParamNames<P extends string> = P extends `${string}$${infer N}/${infer R}`
  ? N | ParamNames<`/${R}`>
  : P extends `${string}$${infer N}`
    ? N
    : never;

/** Строка запроса: «?part=requests»; undefined — параметра нет. */
export type Search = Readonly<Record<string, string | undefined>>;

/** Аргументы ссылки: у окна с параметрами — (params, search), без них — (search). */
export type HrefArgs<P extends string> = [ParamNames<P>] extends [never]
  ? [search?: Search]
  : [params: Readonly<Record<ParamNames<P>, string>>, search?: Search];

/** Подставить параметры в шаблон адреса и дописать строку запроса. */
export function fillPath(
  path: string,
  params: Readonly<Record<string, string>>,
  search?: Search,
): string {
  const filled = path.replace(/\$([A-Za-z]+)/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined || value === "") throw new Error(`screen ${path}: no param ${name}`);
    return encodeURIComponent(value);
  });
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search ?? {})) {
    if (value !== undefined) query.set(key, value);
  }
  const tail = query.toString();
  return tail ? `${filled}?${tail}` : filled;
}

/** Функция ссылок приложения: clientHref("contract", { id }). */
export function hrefBuilder<S extends ScreenMap>(screens: S) {
  return <K extends Extract<keyof S, string>>(id: K, ...args: HrefArgs<S[K]["path"]>): string => {
    const path = screens[id]?.path;
    if (path === undefined) throw new Error(`no screen ${id}`);
    const hasParams = path.includes("$");
    const params = (hasParams ? args[0] : {}) as Record<string, string>;
    const search = (hasParams ? args[1] : args[0]) as Search | undefined;
    return fillPath(path, params, search);
  };
}

/** Ключи окон с пунктом в области меню — по порядку. */
export function menuOf<S extends ScreenMap>(
  screens: S,
  area: MenuArea,
): Extract<keyof S, string>[] {
  return (Object.entries(screens) as [Extract<keyof S, string>, ScreenDef][])
    .filter(([, s]) => s.menu?.area === area)
    .sort(([, a], [, b]) => (a.menu?.order ?? 0) - (b.menu?.order ?? 0))
    .map(([key]) => key);
}

/** Имя маршрута Expo Router у вкладки: «/» → index, «/find» → find. */
export function expoRouteName(path: string): string {
  return path === "/" ? "index" : path.replace(/^\//, "");
}

/** Имя окна в Stack Expo Router: «/accept/$id» → accept/[id]. */
export function expoStackName(path: string): string {
  return path.replace(/^\//, "").replace(/\$([A-Za-z]+)/g, "[$1]") || "index";
}

/** Окна, которые открываются поверх (presentation: "modal"). */
export function modalScreens(screens: ScreenMap): string[] {
  return Object.values(screens)
    .filter((s) => s.presentation === "modal")
    .map((s) => expoStackName(s.path));
}

/** Все id блоков: группа, затем её блоки — по порядку. */
export function blockIds(blocks: readonly ScreenBlock[] | undefined): string[] {
  return (blocks ?? []).flatMap((b) => (typeof b === "string" ? [b] : [b.id, ...b.blocks]));
}

type FlatBlock<B> = B extends string
  ? B
  : B extends { id: infer I extends string; blocks: readonly (infer C extends string)[] }
    ? I | C
    : never;

/** id блоков окна типом: BlockIdOf<typeof CLIENT_SCREENS.home> — "hero" | … */
export type BlockIdOf<S> = S extends { blocks: readonly (infer B)[] } ? FlatBlock<B> : never;

/** Код блока: как нарисовать; rises — поднимается ступенькой при появлении. */
export interface BlockImpl<C, R> {
  rises?: true;
  /**
   * step — место среди поднимающихся блоков своего списка (0, 1, …: Appear
   * index, --rise-step); inner — блоки группы, уже нарисованные по порядку.
   */
  render(ctx: C, place: { step: number; inner: R[] }): R;
}

/** Код всех блоков окна — ровно по id из реестра (лишний или пропущенный не соберётся). */
export type BlockImpls<B extends string, C, R> = { readonly [K in B]: BlockImpl<C, R> };

/**
 * Нарисовать блоки окна по списку реестра. keyed — обернуть с ключом
 * (React: <Fragment key={id}>). Ступенька считается по списку, а не по тому,
 * что блок сейчас виден: скрытый блок место не освобождает.
 */
export function renderBlocks<B extends string, C, R>(
  blocks: readonly ScreenBlock[],
  impl: BlockImpls<B, C, R>,
  ctx: C,
  keyed: (id: B, node: R) => R,
): R[] {
  let step = 0;
  return blocks.map((b) => {
    const id = (typeof b === "string" ? b : b.id) as B;
    const block = impl[id] as BlockImpl<C, R> | undefined;
    if (block === undefined) throw new Error(`block ${id}: no implementation`);
    const inner = typeof b === "string" ? [] : renderBlocks(b.blocks, impl, ctx, keyed);
    const node = block.render(ctx, { step: block.rises ? step++ : step, inner });
    return keyed(id, node);
  });
}
