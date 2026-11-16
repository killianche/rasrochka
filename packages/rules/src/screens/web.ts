// Окна веб-кабинета магазина и админки платформы (apps/web, TanStack Router).
// Пункт меню (menu) — раздел: из него строятся боковое меню, нижняя панель
// телефона (первые три пункта кабинета — «Сегодня · Заявки · Покупатели» — и «Ещё»,
// D-144), маршруты разделов и «Нет доступа»
// (apps/web/src/access/sections.ts). Остальные окна — подмаршруты router.tsx
// с адресом отсюда. Переставить раздел в меню — поменять order; перенести в
// другую группу меню («Главное», «Деньги», «Настройки», D-132) — поменять group.
//
// links веба сверяет с кодом packages/site-map (фаза 1b): страница окна по
// apps/web/src/router.tsx, её импорты, ссылки webPath(…) в них. Боковое меню
// (пункты разделов, «Новый договор», «Новый клиент») и «Нет доступа» есть на
// каждом окне кабинета — в links не повторяются; переходы по правам («/» → первый
// доступный раздел) — WEB_COMPUTED_LINKS в packages/site-map/src/web.ts.
// Окна только демо-сборки — web-dev.ts (их адресов
// не должно быть в рабочей сборке: apps/web/scripts/check-prod-build.mjs).
import { defineScreens } from "./types";

export const WEB_SCREENS = defineScreens({
  home: { path: "/", title: "screens.web.home", links: ["today", "admin-overview", "register"] },
  today: {
    path: "/today",
    title: "sections.today.title",
    menu: { area: "cabinet", order: 1, group: "main" },
    action: "today.view",
    links: [
      "contract",
      "client",
      "clients",
      "reports",
      "contract-new",
      "product-new",
      "staff",
      "tariffs",
    ],
    // Блоки «Сегодня» сверху вниз (этап 4 «Сейфа», D-144); группа — сетка со
    // своими блоками (код — apps/web/src/features/today/today-page.tsx,
    // TODAY_BLOCKS). Прогноз и касса — свои окна: «Касса» в меню, прогноз — из «Отчётов».
    blocks: [
      "first-steps",
      { id: "glance", blocks: ["received", "wait-tile", "late-tile"] },
      "empty",
      "checks",
      "disputes",
      { id: "stacks", blocks: ["wait", "late"] },
      "paid",
    ],
  },
  calculator: {
    path: "/calculator",
    title: "sections.calculator.title",
    menu: { area: "cabinet", order: 7, group: "money" },
    action: "tariffs.view",
    links: ["contract-new", "tariffs"],
  },
  // Прежний список «Рассрочки» (владелец 16.11.2026, D-156: «убрать эти страницы»):
  // адрес остался ради закладок и вложенных окон договора, ведёт в «Покупатели».
  contracts: {
    path: "/contracts",
    title: "sections.contracts.title",
    menu: { area: "cabinet", order: 4, inside: "clients", group: "main" },
    action: "contracts.view",
    links: ["clients"],
  },
  // «Покупатели» (D-144, D-156): стопки по делам, а «списком» — порядок в том же окне
  // (по сроку, просрочке, остатку, «скоро закроют», по имени) вместо двух старых страниц.
  clients: {
    path: "/clients",
    title: "sections.clients.title",
    menu: { area: "cabinet", order: 3, group: "main" },
    action: "clients.view",
    links: ["client", "client-new", "client-import", "contract", "contract-new"],
  },
  cash: {
    path: "/cash",
    title: "sections.cash.title",
    menu: { area: "cabinet", order: 6, group: "money" },
    action: "cash.view",
    links: ["contract"],
  },
  // Заявки покупателей с витрины (D-105, D-107): счётчик необработанных у пункта.
  requests: {
    path: "/requests",
    title: "sections.requests.title",
    menu: { area: "cabinet", order: 2, group: "main" },
    action: "requests.view",
    links: ["contract-new"],
  },
  products: {
    path: "/products",
    title: "sections.products.title",
    menu: { area: "cabinet", order: 5, group: "main" },
    action: "products.view",
    links: [
      "product",
      "product-new",
      "product-import",
      "product-import-done",
      "product-photos",
      "tariffs",
    ],
  },
  tariffs: {
    path: "/tariffs",
    title: "sections.tariffs.title",
    menu: { area: "cabinet", order: 9, group: "settings" },
    action: "tariffs.manage",
    links: ["tariff", "tariff-new"],
  },
  staff: {
    path: "/staff",
    title: "sections.staff.title",
    menu: { area: "cabinet", order: 10, group: "settings" },
    action: "staff.manage",
    links: [],
  },
  reports: {
    path: "/reports",
    title: "sections.reports.title",
    menu: { area: "cabinet", order: 8, group: "money" },
    action: "reports.view",
    // Прогноз по графику (E1.9б) — ссылкой в шапке «Отчётов» (с «Сегодня» его убрали, этап 4).
    links: ["today-forecast"],
  },
  "admin-overview": {
    path: "/admin",
    title: "sections.admin-overview.title",
    menu: { area: "admin", order: 1 },
    links: ["admin-orgs", "admin-audit", "admin-org"],
  },
  "admin-orgs": {
    path: "/admin/orgs",
    title: "sections.admin-orgs.title",
    menu: { area: "admin", order: 2 },
    links: ["admin-org"],
  },
  "admin-moderation": {
    path: "/admin/moderation",
    title: "sections.admin-moderation.title",
    menu: { area: "admin", order: 3 },
    links: [],
  },
  "admin-people": {
    path: "/admin/people",
    title: "sections.admin-people.title",
    menu: { area: "admin", order: 4 },
    links: ["admin-person", "admin-org"],
  },
  "admin-notifications": {
    path: "/admin/notifications",
    title: "sections.admin-notifications.title",
    menu: { area: "admin", order: 5 },
    links: ["admin-org"],
  },
  "admin-audit": {
    path: "/admin/audit",
    title: "sections.admin-audit.title",
    menu: { area: "admin", order: 6 },
    links: ["admin-org"],
  },
  "today-forecast": {
    path: "/today/forecast",
    title: "screens.web.todayForecast",
    parent: "today",
    links: ["today", "contract"],
  },
  "tariff-new": {
    path: "/tariffs/new",
    title: "screens.web.tariffNew",
    parent: "tariffs",
    links: ["tariffs"],
  },
  tariff: {
    path: "/tariffs/$tariffId",
    title: "screens.web.tariff",
    parent: "tariffs",
    links: ["tariffs"],
  },
  "product-new": {
    path: "/products/new",
    title: "screens.web.productNew",
    parent: "products",
    links: ["products", "calculator", "tariffs"],
  },
  "product-import": {
    path: "/products/import",
    title: "screens.web.productImport",
    parent: "products",
    links: ["products", "product-import-done", "product-photos"],
  },
  "product-import-done": {
    path: "/products/import/$importId",
    title: "screens.web.productImportDone",
    parent: "product-import",
    links: ["products", "product-import", "product-photos"],
  },
  "product-photos": {
    path: "/products/photos",
    title: "screens.web.productPhotos",
    parent: "products",
    links: ["products"],
  },
  product: {
    path: "/products/$productId",
    title: "screens.web.product",
    parent: "products",
    links: ["products", "calculator", "tariffs"],
  },
  // Импорт клиентов и рассрочек из Excel (E2.5, D-121): только владелец.
  "client-import": {
    path: "/clients/import",
    title: "screens.web.clientImport",
    parent: "clients",
    action: "clients.import",
    links: ["clients"],
  },
  "client-new": {
    path: "/clients/new",
    title: "screens.web.clientNew",
    parent: "clients",
    links: ["client", "clients", "contract-new"],
  },
  client: {
    path: "/clients/$personId",
    title: "screens.web.client",
    parent: "clients",
    links: ["clients", "contract", "contract-new"],
  },
  "contract-new": {
    path: "/contracts/new",
    title: "screens.web.contractNew",
    parent: "contracts",
    links: ["contract", "client", "client-new"],
  },
  contract: {
    path: "/contracts/$contractId",
    title: "screens.web.contract",
    parent: "contracts",
    links: ["clients", "client", "contract-operation", "contract-new"],
  },
  "contract-operation": {
    path: "/contracts/$contractId/change/$screen",
    title: "screens.web.contractOperation",
    parent: "contract",
    // Неизвестная операция в адресе — карточка договора с её переходами.
    links: ["contract", "clients", "client", "contract-new"],
  },
  "admin-org": {
    path: "/admin/orgs/$orgId",
    title: "screens.web.adminOrg",
    parent: "admin-orgs",
    links: ["admin-orgs", "admin-audit"],
  },
  "admin-person": {
    path: "/admin/people/$personId",
    title: "screens.web.adminPerson",
    parent: "admin-people",
    links: ["admin-people", "admin-org"],
  },
  login: { path: "/login", title: "screens.web.login", public: true, links: ["home"] },
  register: { path: "/register", title: "screens.web.register", links: ["home", "login"] },
  photo: { path: "/photo", title: "screens.web.photo", public: true, links: [] },
  "payoff-check": {
    path: "/proverka",
    title: "screens.web.payoffCheck",
    public: true,
    links: [],
  },
});

export type WebScreen = keyof typeof WEB_SCREENS;

/** Пункты меню веба: разделы кабинета и админки (SectionId). */
export type WebSection = {
  [K in WebScreen]: (typeof WEB_SCREENS)[K] extends { menu: object } ? K : never;
}[WebScreen];

/** Адрес-шаблон окна веба — литералом, как ждёт TanStack Router (`to`, `path`). */
export function webPath<K extends WebScreen>(id: K): (typeof WEB_SCREENS)[K]["path"] {
  return WEB_SCREENS[id].path;
}
