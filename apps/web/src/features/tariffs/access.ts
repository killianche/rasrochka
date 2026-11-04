// Условия рассрочки настраивает владелец (03 §2): действие tariffs.manage.
import { useRoleCan } from "@/access/can";

export function useCanEditTariffs(): boolean {
  return useRoleCan("tariffs.manage");
}
