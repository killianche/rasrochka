// Раздел «Покупатели» (D-132, D-144): вкладки «Рассрочки» и «Все клиенты» в заголовке
// (просьба владельца 11.11.2026). Одно место для обеих страниц.

import { webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { canAccess, sectionById } from "@/access/sections";
import type { PageTab } from "@/components/page";
import { useMe } from "@/features/shell/me-context";

export function useInstallmentTabs(): readonly PageTab[] | undefined {
  const me = useMe();
  if (!canAccess(me, "contracts") || !canAccess(me, "clients")) return undefined;
  // Адреса — из карты окон (webPath): карта видит переход между вкладками.
  return [
    { to: webPath("contracts"), label: t.sections.contracts.tab },
    { to: webPath("clients"), label: sectionById("clients").title },
  ];
}
