// Карта окон (D-115) — один источник для вкладок, меню, адресов и ссылок трёх
// приложений. Карта для людей — docs/site-map.md и /karta/ (собирает
// packages/site-map: `pnpm --filter @rasrochka/site-map generate`).
import { APP_TAB_ICON, BUSINESS_TAB_ICON } from "../icons";
import type { OrgAction } from "../permissions";
import { BUSINESS_SCREENS, type BusinessScreen } from "./business";
import { CLIENT_SCREENS, type ClientScreen } from "./client";
import { expoRouteName, hrefBuilder, menuOf } from "./types";
import { WEB_SCREENS } from "./web";
import { WEB_DEV_SCREENS } from "./web-dev";

export * from "./business";
export * from "./client";
export * from "./types";
export * from "./web";
export * from "./web-dev";

/** Все окна по приложениям — для карты и проверок (веб — вместе с окнами демо-сборки). */
export const SCREENS = {
  client: CLIENT_SCREENS,
  business: BUSINESS_SCREENS,
  web: { ...WEB_SCREENS, ...WEB_DEV_SCREENS },
} as const;

/** Ссылка на окно покупателя: clientHref("contract", { id }). */
export const clientHref = hrefBuilder(CLIENT_SCREENS);
/** Ссылка на окно магазина: businessHref("accept", { id }). */
export const businessHref = hrefBuilder(BUSINESS_SCREENS);

type TabKey<S> = { [K in keyof S]: S[K] extends { menu: { area: "tabs" } } ? K : never }[keyof S];

/** Вкладки покупателя по порядку: родные (_layout.tsx) и веб-демо (_layout.web.tsx). */
export const CLIENT_TABS = menuOf(CLIENT_SCREENS, "tabs").map((key) => {
  const tab = key as TabKey<typeof CLIENT_SCREENS> & ClientScreen;
  return { key: tab, route: expoRouteName(CLIENT_SCREENS[tab].path), ...APP_TAB_ICON[tab] };
});

export type BusinessTab = TabKey<typeof BUSINESS_SCREENS> & BusinessScreen;

/** Вкладки магазина по порядку; action — кому видна (null — всем). */
export const BUSINESS_TABS = menuOf(BUSINESS_SCREENS, "tabs").map((key) => {
  const tab = key as BusinessTab;
  const screen: { path: string; action?: OrgAction } = BUSINESS_SCREENS[tab];
  return {
    key: tab,
    route: expoRouteName(screen.path),
    action: screen.action ?? null,
    ...BUSINESS_TAB_ICON[tab],
  };
});
