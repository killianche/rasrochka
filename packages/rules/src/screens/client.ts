// Окна приложения покупателя (apps/client, Expo Router). Вкладки — меню D-107:
// Главная · Рассрочки · Товары · Профиль; переставить вкладку — поменять order.
// links — куда окно ведёт по коду (сверяет packages/site-map): вкладки ведут
// на «Вход», «Правила» и «Подтвердите, что это вы» через BuyerGate.
import { defineScreens } from "./types";

const GATE = ["login", "legal", "identity"] as const;

// Корневой _layout — из любого окна: касание push (напоминание о платеже, поручителю,
// подтверждение договора — E1.7, D-133, D-134, D-142, src/push-href.ts) и виджета iOS
// (D-138, src/widget/snapshot.ts) открывает договор, «Рассрочки» или окно поручителя.
const ROOT = ["contract", "contract-confirm", "installments", "guarantee", "guarantees"] as const;

export const CLIENT_SCREENS = defineScreens({
  home: {
    path: "/",
    title: "buyer.tabs.home",
    menu: { area: "tabs", order: 1 },
    links: ["contract", "contract-confirm", "lookup", "guarantee", ...GATE, ...ROOT],
    // Блоки «Главной» сверху вниз (код — apps/client/src/home/blocks.tsx).
    blocks: [
      {
        id: "summary",
        blocks: ["hero", "overdue-stores", "awaiting", "lookups", "guarantees"],
      },
      "payments",
    ],
  },
  installments: {
    path: "/installments",
    title: "buyer.tabs.installments",
    menu: { area: "tabs", order: 2 },
    links: ["contract", "contract-confirm", "product", "store", "requests", ...GATE, ...ROOT],
  },
  catalog: {
    path: "/catalog",
    title: "buyer.tabs.catalog",
    menu: { area: "tabs", order: 3 },
    links: ["product", ...GATE, ...ROOT],
  },
  profile: {
    path: "/profile",
    title: "buyer.tabs.profile",
    menu: { area: "tabs", order: 4 },
    links: ["qr", "favorites", "history-log", "guarantees", "account-delete", ...GATE, ...ROOT],
  },
  contract: {
    path: "/contract/$id",
    title: "screens.client.contract",
    parent: "installments",
    links: ["contract-confirm", ...ROOT],
  },
  "contract-confirm": {
    path: "/contract/$id/confirm",
    title: "screens.client.contractConfirm",
    parent: "contract",
    links: ["home", ...ROOT],
  },
  "contract-schedule": {
    path: "/contract/$id/schedule",
    title: "screens.client.contractSchedule",
    parent: "contract",
    links: [...ROOT],
  },
  product: {
    path: "/product/$id",
    title: "screens.client.product",
    parent: "catalog",
    links: ["store", "apply", ...ROOT],
  },
  store: {
    path: "/store/$id",
    title: "screens.client.store",
    parent: "product",
    links: ["product", "apply-store", ...ROOT],
  },
  apply: {
    path: "/apply/$id",
    title: "screens.client.apply",
    parent: "product",
    links: ["installments", ...ROOT],
  },
  "apply-store": {
    path: "/apply-store/$id",
    title: "screens.client.applyStore",
    parent: "store",
    links: ["installments", ...ROOT],
  },
  requests: {
    path: "/requests",
    title: "screens.client.requests",
    parent: "installments",
    links: ["product", "store", ...ROOT],
  },
  favorites: {
    path: "/favorites",
    title: "screens.client.favorites",
    parent: "profile",
    links: ["product", ...ROOT],
  },
  // История с согласия (E2.1, D-116): запрос магазина и «Кто смотрел».
  lookup: {
    path: "/lookup/$id",
    title: "screens.client.lookup",
    parent: "home",
    links: [...ROOT],
  },
  "history-log": {
    path: "/history",
    title: "screens.client.historyLog",
    parent: "profile",
    links: [...ROOT],
  },
  // Поручитель (E2.4, D-120): «Я поручитель» из «Профиля», приглашение — с «Главной».
  guarantees: {
    path: "/guarantees",
    title: "screens.client.guarantees",
    parent: "profile",
    links: ["guarantee", ...ROOT],
  },
  guarantee: {
    path: "/guarantee/$id",
    title: "screens.client.guarantee",
    parent: "guarantees",
    links: [...ROOT],
  },
  // QR клиента (E2.8, D-123): код для продавца, вход — из «Профиля».
  qr: {
    path: "/qr",
    title: "screens.client.qr",
    parent: "profile",
    links: [...ROOT],
  },
  "account-delete": {
    path: "/account/delete",
    title: "screens.client.accountDelete",
    parent: "profile",
    links: [...ROOT],
  },
  login: { path: "/login", title: "screens.client.login", public: true, links: [...ROOT] },
  legal: { path: "/legal", title: "screens.client.legal", links: ["home", ...ROOT] },
  identity: {
    path: "/identity",
    title: "screens.client.identity",
    links: ["home", "login", ...ROOT],
  },
  "dev-ui": { path: "/dev/ui", title: "screens.devUi", dev: true, links: [...ROOT] },
});

export type ClientScreen = keyof typeof CLIENT_SCREENS;
