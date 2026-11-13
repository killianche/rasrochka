// Окна веба только для демо-сборки (VITE_DEMO_LOGIN=1): вход по ссылке и
// витрина компонентов. Отдельно от WEB_SCREENS, чтобы рабочая сборка их не
// тянула — в ней не должно быть даже адреса /demo/$who
// (apps/web/scripts/check-prod-build.mjs). На карте — в одном списке с веб-окнами.
import { hrefBuilder, type ScreenDef } from "./types";
import type { WebScreen } from "./web";

export const WEB_DEV_SCREENS = {
  "demo-login": {
    path: "/demo/$who",
    title: "screens.web.demoLogin",
    public: true,
    dev: true,
    links: ["home", "login", "register"],
  },
  "dev-ui": { path: "/dev/ui", title: "screens.devUi", dev: true, links: [] },
} as const satisfies Record<string, ScreenDef<WebScreen | "demo-login" | "dev-ui">>;

export type WebDevScreen = keyof typeof WEB_DEV_SCREENS;

/** Адрес окна демо-сборки — литералом для TanStack Router. */
export function webDevPath<K extends WebDevScreen>(id: K): (typeof WEB_DEV_SCREENS)[K]["path"] {
  return WEB_DEV_SCREENS[id].path;
}

/** Готовая ссылка на окно демо-сборки: webDevHref("demo-login", { who }) → «/demo/owner». */
export const webDevHref = /* @__PURE__ */ hrefBuilder(WEB_DEV_SCREENS);
