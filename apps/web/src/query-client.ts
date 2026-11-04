// TanStack Query веба. networkMode "always": без сети запрос сразу падает с
// «Нет связи» и экран показывает это, а не вечный скелетон. Повторяем только
// недоступный сервер; отказы (4xx) и «нет сети» — сразу на экран.
import { getMeQueryKey } from "@rasrochka/api-client";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiFailure } from "@/api/errors";

/**
 * Магазин закрыт или человека отключили (Б-1, E1.8): ответ любого запроса —
 * повод перечитать «кто я». Кабинет тогда покажет выбор магазина с причиной,
 * а не «Не удалось загрузить · Повторить», которое не поможет (разбор цикла 6).
 */
const LOST_ORG_CODES = new Set(["auth.org_blocked", "auth.org_forbidden"]);
const lostOrg = (error: unknown) =>
  error instanceof ApiFailure && LOST_ORG_CODES.has(error.code ?? "");

export function createAppQueryClient({ retry = true }: { retry?: boolean } = {}) {
  const onError = (error: unknown) => {
    if (lostOrg(error)) void client.invalidateQueries({ queryKey: getMeQueryKey() });
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // Сам «кто я» с закрытым магазином разбирает meQueryOptions (adapter.ts).
        if ((query.queryKey[0] as { _id?: string } | undefined)?._id !== "getMe") onError(error);
      },
    }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        networkMode: "always",
        staleTime: 30_000,
        retry: retry
          ? (count, error) =>
              error instanceof ApiFailure && error.kind === "unavailable" && count < 2
          : false,
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
  return client;
}
