// Маршруты веба — кодом, а не файлами: разделы строятся из одного списка
// SECTIONS (меню, адреса и проверка «Нет доступа» не расходятся), не нужен
// сгенерированный routeTree.gen.ts, который пришлось бы прятать от Biome и
// собирать до typecheck. Проверка входа — в beforeLoad, прав — в разделе.
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
  redirect,
} from "@tanstack/react-router";
import { SECTIONS } from "@/access/sections";
import { session } from "@/api/session";
import { LoginPage } from "@/features/auth/login-page";
import { RegisterStorePage } from "@/features/org/register-page";
import { HomePage } from "@/features/sections/home-page";
import { NotFoundPage } from "@/features/sections/not-found-page";
import { SectionPage } from "@/features/sections/section-page";
import { AppLayout } from "@/features/shell/app-layout";

export interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  beforeLoad: () => {
    if (session.hasSession()) throw redirect({ to: "/" });
  },
  component: LoginPage,
});

/** Регистрация магазина: за входом, но без меню — у человека ещё нет магазина. */
const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register",
  beforeLoad: () => {
    if (!session.hasSession()) throw redirect({ to: "/login" });
  },
  component: RegisterStorePage,
});

/** Всё за входом: боковое меню по ролям и разделы. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: () => {
    if (!session.hasSession()) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  component: HomePage,
});

const sectionRoutes = SECTIONS.map((section) =>
  createRoute({
    getParentRoute: () => appRoute,
    path: section.path,
    component: () => <SectionPage id={section.id} />,
  }),
);

const routeTree = rootRoute.addChildren([
  loginRoute,
  registerRoute,
  appRoute.addChildren([homeRoute, ...sectionRoutes]),
]);

export function createAppRouter({
  queryClient,
  history,
}: {
  queryClient: QueryClient;
  history?: RouterHistory;
}) {
  return createRouter({
    routeTree,
    context: { queryClient },
    ...(history ? { history } : {}),
    defaultPreload: "intent",
    scrollRestoration: true,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
