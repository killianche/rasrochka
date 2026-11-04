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
import { SECTIONS, type SectionId } from "@/access/sections";
import { session } from "@/api/session";
import { AdminGate } from "@/features/admin/admin-gate";
import { AdminAuditPage } from "@/features/admin/audit-page";
import { AdminOrgPage } from "@/features/admin/org-page";
import { AdminOrgsPage } from "@/features/admin/orgs-page";
import { AdminOverviewPage } from "@/features/admin/overview-page";
import { LoginPage } from "@/features/auth/login-page";
import { CalculatorPage } from "@/features/calculator/calculator-page";
import { ClientCardPage } from "@/features/clients/client-card-page";
import { ClientNewPage } from "@/features/clients/client-new-page";
import { ClientsPage } from "@/features/clients/clients-page";
import { RegisterStorePage } from "@/features/org/register-page";
import { PhonePhotoPage } from "@/features/phone-photo/phone-photo-page";
import { ImportPage } from "@/features/products/import-page";
import { PhotosPage } from "@/features/products/photos-page";
import { ProductEditorPage } from "@/features/products/product-editor";
import { ProductsPage } from "@/features/products/products-page";
import { HomePage } from "@/features/sections/home-page";
import { NotFoundPage } from "@/features/sections/not-found-page";
import { SectionPage } from "@/features/sections/section-page";
import { AppLayout } from "@/features/shell/app-layout";
import { TariffEditorPage } from "@/features/tariffs/tariff-editor";
import { TariffsPage } from "@/features/tariffs/tariffs-page";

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

/** «Снять телефоном»: страница на телефоне по QR — без входа (секрет в «#»). */
const phonePhotoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/photo",
  component: PhonePhotoPage,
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

/** Разделы, у которых уже есть свой экран; остальные — честная заглушка. */
const SECTION_PAGES: Partial<Record<SectionId, () => React.ReactNode>> = {
  "admin-overview": () => (
    <AdminGate>
      <AdminOverviewPage />
    </AdminGate>
  ),
  "admin-orgs": () => (
    <AdminGate>
      <AdminOrgsPage />
    </AdminGate>
  ),
  "admin-audit": () => (
    <AdminGate>
      <AdminAuditPage />
    </AdminGate>
  ),
  tariffs: () => <TariffsPage />,
  calculator: () => <CalculatorPage />,
  products: () => <ProductsPage />,
  clients: () => <ClientsPage />,
};

const sectionRoutes = SECTIONS.map((section) =>
  createRoute({
    getParentRoute: () => appRoute,
    path: section.path,
    component: SECTION_PAGES[section.id] ?? (() => <SectionPage id={section.id} />),
  }),
);

const newTariffRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/tariffs/new",
  component: () => <TariffEditorPage />,
});

const newProductRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/products/new",
  component: () => <ProductEditorPage />,
});

const importRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/products/import",
  component: () => <ImportPage />,
});

const importDoneRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/products/import/$importId",
  component: function ImportById() {
    const { importId } = importDoneRoute.useParams();
    return <ImportPage id={importId} />;
  },
});

const photosRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/products/photos",
  component: () => <PhotosPage />,
});

const editProductRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/products/$productId",
  component: function EditProduct() {
    const { productId } = editProductRoute.useParams();
    return <ProductEditorPage id={productId} />;
  },
});

const newClientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/clients/new",
  component: () => <ClientNewPage />,
});

const clientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/clients/$personId",
  component: function ClientById() {
    const { personId } = clientRoute.useParams();
    return <ClientCardPage key={personId} id={personId} />;
  },
});

const adminOrgRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/admin/orgs/$orgId",
  component: function AdminOrg() {
    const { orgId } = adminOrgRoute.useParams();
    return (
      <AdminGate>
        <AdminOrgPage id={orgId} />
      </AdminGate>
    );
  },
});

const editTariffRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/tariffs/$tariffId",
  component: function EditTariff() {
    const { tariffId } = editTariffRoute.useParams();
    return <TariffEditorPage id={tariffId} />;
  },
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  registerRoute,
  phonePhotoRoute,
  appRoute.addChildren([
    homeRoute,
    ...sectionRoutes,
    newTariffRoute,
    editTariffRoute,
    newProductRoute,
    importRoute,
    importDoneRoute,
    photosRoute,
    editProductRoute,
    newClientRoute,
    clientRoute,
    adminOrgRoute,
  ]),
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
