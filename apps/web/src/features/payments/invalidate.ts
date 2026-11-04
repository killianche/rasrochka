// После операции с деньгами: «Сегодня», касса, списки, платежи и карточка
// договора — заново с сервера. Отдельно от окон: «Сегодня» берёт это сразу,
// а окна приёма и сторно грузятся кусками при открытии.
import type { QueryClient } from "@tanstack/react-query";
import { contractKey } from "@/api/adapter";

export function invalidateMoney(queryClient: QueryClient, contractId: string) {
  for (const key of [["today"], ["cash"], ["contracts"], ["payments", contractId]]) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
  void queryClient.invalidateQueries({ queryKey: contractKey(contractId) });
}
