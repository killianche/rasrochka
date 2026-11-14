// Окна приложения магазина (apps/business, Expo Router). Вкладки: «Сегодня»,
// «Найти», «Касса», «Ещё» — кому какие, решает action (матрица прав);
// «Кассиру не показывать „Найти“» — поменять action. Почти все окна за
// BusinessGate: нет входа — «Вход», нет магазина — «Выберите магазин».
import { defineScreens } from "./types";

// Корневой _layout: вход и выбор магазина (BusinessGate), касание push «Новая
// заявка» открывает заявку из любого окна (D-131, src/push-href.ts).
const GATE = ["login", "store", "request"] as const;

export const BUSINESS_SCREENS = defineScreens({
  today: {
    path: "/",
    title: "business.tabs.today",
    menu: { area: "tabs", order: 1 },
    action: "today.view",
    links: ["accept", "contract", ...GATE],
    // Блоки «Сегодня» сверху вниз (код — apps/business/app/(tabs)/index.tsx, TODAY_BLOCKS).
    blocks: ["hero", "empty", "overdue", "due-today"],
  },
  find: {
    path: "/find",
    title: "business.tabs.find",
    menu: { area: "tabs", order: 2 },
    action: "contracts.view",
    links: ["accept", "contract", ...GATE],
  },
  cash: {
    path: "/cash",
    title: "business.tabs.cash",
    menu: { area: "tabs", order: 3 },
    action: "cash.view",
    links: [...GATE],
  },
  more: {
    path: "/more",
    title: "business.tabs.more",
    menu: { area: "tabs", order: 4 },
    links: ["dev-ui", ...GATE],
  },
  contract: {
    path: "/contract/$id",
    title: "screens.business.contract",
    parent: "find",
    links: ["accept", ...GATE],
  },
  // Заявка покупателя (D-131): сюда ведёт push «Новая заявка»; ?org — магазин заявки.
  request: {
    path: "/request/$id",
    title: "screens.business.request",
    parent: "today",
    action: "requests.view",
    links: ["login", "store"],
  },
  accept: {
    path: "/accept/$id",
    title: "screens.business.accept",
    parent: "today",
    presentation: "modal",
    links: [...GATE],
  },
  store: {
    path: "/store",
    title: "screens.business.store",
    links: ["today", "login", "request"],
  },
  login: {
    path: "/login",
    title: "screens.business.login",
    public: true,
    links: ["request"],
  },
  "dev-ui": { path: "/dev/ui", title: "screens.devUi", dev: true, links: ["request"] },
});

export type BusinessScreen = keyof typeof BUSINESS_SCREENS;
