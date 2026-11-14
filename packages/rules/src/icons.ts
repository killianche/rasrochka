// Какая иконка у какого раздела и действия (цикл 12) — одна карта на веб и
// приложения. Имя — как у файла Lucide («calendar-days»); картинку по имени
// даёт реестр: веб — apps/web/src/components/ui/icons.ts, приложения —
// packages/ui-native/src/components/icons.ts. Новое имя здесь без картинки в
// реестре не соберётся (тип IconName). Иконки статусов — в STATUS_LOOK.
//
// Нужно поменять иконку «Позвонить» во всём продукте — меняется одна строка.

import type { STATUS_LOOK } from "./status-look";

/** Разделы кабинета и админки (окна веба с пунктом меню, screens/web.ts). */
export const SECTION_ICON = {
  today: "calendar-days",
  calculator: "calculator",
  // Раздел «Клиенты» (D-132): вкладки «Рассрочки» и «Все клиенты».
  contracts: "users",
  clients: "users",
  cash: "wallet",
  requests: "inbox",
  products: "package",
  tariffs: "tags",
  staff: "id-card",
  reports: "chart-column",
  "admin-overview": "layout-dashboard",
  "admin-orgs": "store",
  "admin-moderation": "shield-check",
  "admin-people": "user-search",
  "admin-notifications": "bell",
  "admin-audit": "scroll-text",
} as const;

/**
 * Вкладки приложения покупателя (порядок — screens/client.ts): Lucide — веб-версия демо, sf / md — родные
 * вкладки iOS (SF Symbols) и Android (Material) в NativeTabs.
 */
export const APP_TAB_ICON = {
  // Меню покупателя (D-107): Главная · Рассрочки · Товары · Профиль.
  home: { icon: "house", sf: "house", md: "home" },
  installments: { icon: "credit-card", sf: "creditcard", md: "credit_card" },
  catalog: { icon: "shopping-bag", sf: "bag", md: "shopping_bag" },
  profile: { icon: "user-round", sf: "person.crop.circle", md: "account_circle" },
} as const;

/** Вкладки приложения магазина: Lucide — веб-версия демо, sf / md — родные вкладки. */
export const BUSINESS_TAB_ICON = {
  today: { icon: "calendar-days", sf: "calendar", md: "calendar_month" },
  find: { icon: "search", sf: "magnifyingglass", md: "search" },
  cash: { icon: "wallet", sf: "banknote", md: "payments" },
  more: { icon: "ellipsis", sf: "ellipsis.circle", md: "more_horiz" },
} as const satisfies Record<string, { icon: IconName; sf: string; md: string }>;

/** Действия: одна иконка у одного смысла на всех экранах. */
export const ACTION_ICON = {
  acceptPayment: "wallet",
  call: "phone",
  /** Написать в WhatsApp — рядом со звонком, если номер WhatsApp указан. */
  whatsapp: "message-circle",
  message: "message-circle",
  remind: "bell",
  print: "printer",
  download: "download",
  more: "ellipsis",
  details: "chevron-down",
  back: "arrow-left",
  open: "chevron-right",
  add: "plus",
  newContract: "file-plus",
  confirm: "badge-check",
  reverse: "undo-2",
  block: "ban",
  close: "x",
  done: "check",
  search: "search",
  copy: "copy",
  /** «Поделиться» ссылкой на товар или магазин (D-126). */
  share: "share-2",
  /** Витрина магазина для покупателей: логотип (D-128). */
  showcase: "store",
  /** Онлайн-оплата магазина через ЮKassa (D-135). */
  onlinePay: "credit-card",
  logout: "log-out",
} as const;

/** Плитки обзора админки (цикл 13): знак у заголовка — найти плитку глазом за секунду. */
export const ADMIN_TILE_ICON = {
  newOrgs: "store",
  contracts: "file-text",
  received: "wallet",
  onTime: "badge-check",
} as const;

type Values<T> = T[keyof T];
type StatusIcon = {
  [K in keyof typeof STATUS_LOOK]: {
    [S in keyof (typeof STATUS_LOOK)[K]]: (typeof STATUS_LOOK)[K][S] extends { icon: infer I }
      ? I
      : never;
  }[keyof (typeof STATUS_LOOK)[K]];
}[keyof typeof STATUS_LOOK];

/** Все имена иконок карты — реестр веба и приложений обязан нарисовать каждое. */
export type IconName =
  | Values<typeof SECTION_ICON>
  | Values<typeof APP_TAB_ICON>["icon"]
  | Values<typeof ACTION_ICON>
  | Values<typeof ADMIN_TILE_ICON>
  | StatusIcon;
