// Корень приложения: кэш запросов и роутер. Выход из сессии (в том числе
// отозванный refresh) перезапускает проверки маршрутов — и человек на входе.

import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect } from "react";
import { session } from "@/api/session";
import type { AppRouter } from "@/router";

export function App({ router, queryClient }: { router: AppRouter; queryClient: QueryClient }) {
  useEffect(
    () =>
      session.subscribe(() => {
        if (session.hasSession()) return;
        queryClient.clear();
        void router.invalidate();
      }),
    [router, queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
