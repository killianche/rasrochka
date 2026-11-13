// «Рассрочки» и «Клиенты» — один раздел меню, две вкладки в заголовке
// (просьба владельца 11.11.2026). Одно место для обеих страниц.

import { webPath } from "@rasrochka/rules";
import { canAccess, sectionById } from "@/access/sections";
import type { PageTab } from "@/components/page";
import { useMe } from "@/features/shell/me-context";

export function useInstallmentTabs(): readonly PageTab[] | undefined {
  const me = useMe();
  if (!canAccess(me, "contracts") || !canAccess(me, "clients")) return undefined;
  // Адреса — из карты окон (webPath): карта видит переход между вкладками.
  return [
    { to: webPath("contracts"), label: sectionById("contracts").title },
    { to: webPath("clients"), label: sectionById("clients").title },
  ];
}
