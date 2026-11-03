// Условия рассрочки настраивает владелец (03 §2); раздел «tariffs» — только ему.
import { canAccess } from "@/access/sections";
import { useMe } from "@/features/shell/me-context";

export function useCanEditTariffs(): boolean {
  return canAccess(useMe(), "tariffs");
}
