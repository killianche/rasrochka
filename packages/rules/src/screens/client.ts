// Окна приложения покупателя (apps/client, Expo Router). Вкладки — меню D-107:
// Главная · Рассрочки · Товары · Профиль; переставить вкладку — поменять order.
// links — куда окно ведёт по коду (сверяет packages/site-map): вкладки ведут
// на «Вход», «Правила» и «Подтвердите, что это вы» через BuyerGate.
import { defineScreens } from "./types";

const GATE = ["login", "legal", "identity"] as const;

export const CLIENT_SCREENS = defineScreens({
  home: {
    path: "/",
    title: "buyer.tabs.home",
    menu: { area: "tabs", order: 1 },
    links: ["contract", "contract-confirm", "lookup", "guarantee", ...GATE],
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
    links: ["contract", "contract-confirm", "product", "store", "requests", ...GATE],
  },
  catalog: {
    path: "/catalog",
    title: "buyer.tabs.catalog",
    menu: { area: "tabs", order: 3 },
    links: ["product", ...GATE],
  },
  profile: {
    path: "/profile",
    title: "buyer.tabs.profile",
    menu: { area: "tabs", order: 4 },
    links: ["qr", "favorites", "history-log", "guarantees", "account-delete", ...GATE],
  },
  contract: {
    path: "/contract/$id",
    title: "screens.client.contract",
    parent: "installments",
    links: ["contract-confirm"],
  },
  "contract-confirm": {
    path: "/contract/$id/confirm",
    title: "screens.client.contractConfirm",
    parent: "contract",
    links: ["home"],
  },
  "contract-schedule": {
    path: "/contract/$id/schedule",
    title: "screens.client.contractSchedule",
    parent: "contract",
    links: [],
  },
  product: {
    path: "/product/$id",
    title: "screens.client.product",
    parent: "catalog",
    links: ["store", "apply"],
  },
  store: {
    path: "/store/$id",
    title: "screens.client.store",
    parent: "product",
    links: ["product", "apply-store"],
  },
  apply: {
    path: "/apply/$id",
    title: "screens.client.apply",
    parent: "product",
    links: ["installments"],
  },
  "apply-store": {
    path: "/apply-store/$id",
    title: "screens.client.applyStore",
    parent: "store",
    links: ["installments"],
  },
  requests: {
    path: "/requests",
    title: "screens.client.requests",
    parent: "installments",
    links: ["product", "store"],
  },
  favorites: {
    path: "/favorites",
    title: "screens.client.favorites",
    parent: "profile",
    links: ["product"],
  },
  // История с согласия (E2.1, D-116): запрос магазина и «Кто смотрел».
  lookup: {
    path: "/lookup/$id",
    title: "screens.client.lookup",
    parent: "home",
    links: [],
  },
  "history-log": {
    path: "/history",
    title: "screens.client.historyLog",
    parent: "profile",
    links: [],
  },
  // Поручитель (E2.4, D-120): «Я поручитель» из «Профиля», приглашение — с «Главной».
  guarantees: {
    path: "/guarantees",
    title: "screens.client.guarantees",
    parent: "profile",
    links: ["guarantee"],
  },
  guarantee: {
    path: "/guarantee/$id",
    title: "screens.client.guarantee",
    parent: "guarantees",
    links: [],
  },
  // QR клиента (E2.8, D-123): код для продавца, вход — из «Профиля».
  qr: {
    path: "/qr",
    title: "screens.client.qr",
    parent: "profile",
    links: [],
  },
  "account-delete": {
    path: "/account/delete",
    title: "screens.client.accountDelete",
    parent: "profile",
    links: [],
  },
  login: { path: "/login", title: "screens.client.login", public: true, links: [] },
  legal: { path: "/legal", title: "screens.client.legal", links: ["home"] },
  identity: { path: "/identity", title: "screens.client.identity", links: ["home", "login"] },
  "dev-ui": { path: "/dev/ui", title: "screens.devUi", dev: true, links: [] },
});

export type ClientScreen = keyof typeof CLIENT_SCREENS;
