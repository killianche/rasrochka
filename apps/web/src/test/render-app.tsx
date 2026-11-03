// Приложение целиком в памяти: роутер с memory history и свой QueryClient.
import { createMemoryHistory } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/app";
import { createAppQueryClient } from "@/query-client";
import { createAppRouter } from "@/router";

export function renderApp(path: string) {
  const queryClient = createAppQueryClient({ retry: false });
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createAppRouter({ queryClient, history });
  const user = userEvent.setup();
  const { unmount } = render(<App router={router} queryClient={queryClient} />);
  return { router, queryClient, user, unmount };
}
