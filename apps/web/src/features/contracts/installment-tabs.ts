// «Рассрочки» и «Клиенты» — один раздел меню, две вкладки в заголовке
// (просьба владельца 11.11.2026). Одно место для обеих страниц.

import { canAccess, sectionById } from "@/access/sections";
import type { PageTab } from "@/components/page";
import { useMe } from "@/features/shell/me-context";

export function useInstallmentTabs(): readonly PageTab[] | undefined {
  const me = useMe();
  if (!canAccess(me, "contracts") || !canAccess(me, "clients")) return undefined;
  return (["contracts", "clients"] as const).map((id) => {
    const s = sectionById(id);
    return { to: s.path, label: s.title };
  });
}
