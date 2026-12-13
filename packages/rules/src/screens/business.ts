// Окна приложения магазина (apps/business, Expo Router). Вкладки: «Сегодня»,
// «Найти», «Касса», «Ещё» — кому какие, решает action (матрица прав);
// «Кассиру не показывать „Найти“» — поменять action. Почти все окна за
// BusinessGate: нет входа — «Вход», нет магазина — «Выберите магазин».
import { defineScreens } from "./types";

// Корневой _layout: вход и выбор магазина (BusinessGate), касание push «Новая
// заявка» открывает заявку, утренняя сводка — «Сегодня» из любого окна (D-131,
// D-134, src/push-href.ts).
const GATE = ["login", "store", "request", "today"] as const;

export const BUSINESS_SCREENS = defineScreens({
  today: {
    path: "/",
    title: "business.tabs.today",
    menu: { area: "tabs", order: 1 },
    action: "today.view",
    links: ["accept", "contract", ...GATE],
    // Блоки «Сегодня» сверху вниз (код — apps/business/app/(tabs)/index.tsx, TODAY_BLOCKS).
    blocks: ["hero", "empty", "due-today", "overdue"],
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
    links: ["clients", "products", "reports", "dev-ui", ...GATE],
  },
  products: {
    path: "/products",
    title: "screens.business.products",
    parent: "more",
    action: "products.view",
    links: ["more", ...GATE],
  },
  reports: {
    path: "/reports",
    title: "screens.business.reports",
    parent: "more",
    action: "reports.view",
    links: ["forecast", "more", ...GATE],
  },
  forecast: {
    path: "/forecast",
    title: "screens.business.forecast",
    parent: "reports",
    action: "today.forecast",
    links: ["forecast-period", "reports", ...GATE],
  },
  "forecast-period": {
    path: "/forecast-period",
    title: "screens.business.period",
    parent: "forecast",
    action: "today.forecast",
    links: ["contract", "forecast", ...GATE],
  },
  clients: {
    path: "/clients",
    title: "screens.business.clients",
    parent: "more",
    action: "clients.view",
    links: ["client", "more", ...GATE],
  },
  client: {
    path: "/clients/$id",
    title: "screens.business.client",
    parent: "clients",
    action: "clients.view",
    links: ["clients", "contract", ...GATE],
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
    links: ["login", "store", "today"],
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
    links: ["request", "today"],
  },
  "dev-ui": { path: "/dev/ui", title: "screens.devUi", dev: true, links: ["request", "today"] },
});

export type BusinessScreen = keyof typeof BUSINESS_SCREENS;
