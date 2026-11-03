// TanStack Query веба. networkMode "always": без сети запрос сразу падает с
// «Нет связи» и экран показывает это, а не вечный скелетон. Повторяем только
// недоступный сервер; отказы (4xx) и «нет сети» — сразу на экран.
import { QueryClient } from "@tanstack/react-query";
import { ApiFailure } from "@/api/errors";

export function createAppQueryClient({ retry = true }: { retry?: boolean } = {}) {
  return new QueryClient({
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
}
