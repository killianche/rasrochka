// Приложение магазина (цикл 13, E0.7): какие вкладки кому — по матрице прав
// (permissions.ts), иконки — Lucide для веб-версии демо и SF Symbols / Material
// для родных вкладок. «Кассиру не показывать „Найти“» — поменять action.
import type { IconName } from "./icons";
import type { OrgAction } from "./permissions";

export const BUSINESS_TABS = [
  {
    key: "today",
    action: "today.view",
    icon: "calendar-days",
    sf: "calendar",
    md: "calendar_month",
  },
  { key: "find", action: "contracts.view", icon: "search", sf: "magnifyingglass", md: "search" },
  { key: "cash", action: "cash.view", icon: "wallet", sf: "banknote", md: "payments" },
  { key: "more", action: null, icon: "ellipsis", sf: "ellipsis.circle", md: "more_horiz" },
] as const satisfies readonly {
  key: string;
  action: OrgAction | null;
  icon: IconName;
  sf: string;
  md: string;
}[];

export type BusinessTab = (typeof BUSINESS_TABS)[number]["key"];

/** Сумма по умолчанию в «Принять» (кабинет и приложение): к оплате сейчас, не больше остатка. */
export function acceptDefaultKop(dueKop: number, remainingKop: number): number {
  return Math.min(dueKop || remainingKop, remainingKop);
}
