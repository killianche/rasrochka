// Маршруты веба — кодом, а не файлами: адреса — из карты окон (D-115,
// WEB_SCREENS в packages/rules/src/screens/web.ts; webPath отдаёт литерал, типы
// ссылок TanStack не слабеют), разделы строятся из одного списка SECTIONS
// (меню, адреса и проверка «Нет доступа» не расходятся). Новый маршрут без
// окна в карте не пропустит тест access/screen-map.test.ts. Не нужен
// сгенерированный routeTree.gen.ts, который пришлось бы прятать от Biome и
// собирать до typecheck. Проверка входа — в beforeLoad, прав — в разделе.

import { webDevPath, webPath } from "@rasrochka/rules";
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
  redirect,
  useNavigate,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { SECTIONS, type SectionId } from "@/access/sections";
import { rememberReturnTo } from "@/api/return-to";
import { session } from "@/api/session";
import { lazyPage } from "@/components/lazy-page";
import { RouteError } from "@/components/states/route-error";
import { AdminGate } from "@/features/admin/admin-gate";
import { LoginPage } from "@/features/auth/login-page";
import { CalculatorPage } from "@/features/calculator/calculator-page";
import { ClientCardPage } from "@/features/clients/client-card-page";
import { ClientsPage } from "@/features/clients/clients-page";
import { validateClientsSearch } from "@/features/clients/clients-search";
import { validateWizardSearch } from "@/features/contracts/contract-form";
import { OPERATION_SCREENS, type OperationScreen } from "@/features/contracts/operations/screens";
import { HomePage } from "@/features/sections/home-page";
import { NotFoundPage } from "@/features/sections/not-found-page";
import { SectionPage } from "@/features/sections/section-page";
import { AppLayout } from "@/features/shell/app-layout";
import { validateCashSearch } from "@/features/today/cash-page";
import { TodayPage } from "@/features/today/today-page";
import { syncThemeWithPath } from "@/lib/theme";

// Экраны, которые нужны не на старте (админка, загрузка Excel, фото, редакторы,
// мастер договора), — отдельными кусками: первая загрузка на слабом телефоне
// легче (разбор 2026-11-04, угол 2). Вход, «Сегодня» (главная, E1.5),
// калькулятор, клиенты и договоры — сразу; окна приёма и сторно, касса — кусками.
const AdminAuditPage = lazyPage(() => import("@/features/admin/audit-page"), "AdminAuditPage");
const AdminNotificationsPage = lazyPage(
  () => import("@/features/admin/notifications-page"),
  "AdminNotificationsPage",
);
const AdminOrgPage = lazyPage(() => import("@/features/admin/org-page"), "AdminOrgPage");
const AdminOrgsPage = lazyPage(() => import("@/features/admin/orgs-page"), "AdminOrgsPage");
const AdminModerationPage = lazyPage(
  () => import("@/features/admin/moderation-page"),
  "AdminModerationPage",
);
const AdminPeoplePage = lazyPage(() => import("@/features/admin/people-page"), "AdminPeoplePage");
const AdminPersonPage = lazyPage(() => import("@/features/admin/people-page"), "AdminPersonPage");
const AdminOverviewPage = lazyPage(
  () => import("@/features/admin/overview-page"),
  "AdminOverviewPage",
);
const ClientImportPage = lazyPage(
  () => import("@/features/clients/import-page"),
  "ClientImportPage",
);
const ClientNewPage = lazyPage(() => import("@/features/clients/client-new-page"), "ClientNewPage");
const ContractCardPage = lazyPage(
  () => import("@/features/contracts/contract-card-page"),
  "ContractCardPage",
);
const OperationPage = lazyPage(
  () => import("@/features/contracts/operations/operation-page"),
  "OperationPage",
);
const ContractNewPage = lazyPage(
  () => import("@/features/contracts/contract-new-page"),
  "ContractNewPage",
);
const RegisterStorePage = lazyPage(
  () => import("@/features/org/register-page"),
  "RegisterStorePage",
);
const PhonePhotoPage = lazyPage(
  () => import("@/features/phone-photo/phone-photo-page"),
  "PhonePhotoPage",
);
const ImportPage = lazyPage(() => import("@/features/products/import-page"), "ImportPage");
const PhotosPage = lazyPage(() => import("@/features/products/photos-page"), "PhotosPage");
const ProductEditorPage = lazyPage(
  () => import("@/features/products/product-editor"),
  "ProductEditorPage",
);
const ReportsPage = lazyPage(() => import("@/features/reports/reports-page"), "ReportsPage");
const ProductsPage = lazyPage(() => import("@/features/products/products-page"), "ProductsPage");
const TariffEditorPage = lazyPage(
  () => import("@/features/tariffs/tariff-editor"),
  "TariffEditorPage",
);
const CashPage = lazyPage(() => import("@/features/today/cash-page"), "CashPage");
const RequestsPage = lazyPage(() => import("@/features/requests/requests-page"), "RequestsPage");
const ForecastPage = lazyPage(() => import("@/features/today/forecast-page"), "ForecastPage");
const StaffPage = lazyPage(() => import("@/features/staff/staff-page"), "StaffPage");
const TariffsPage = lazyPage(() => import("@/features/tariffs/tariffs-page"), "TariffsPage");

export interface RouterContext {
  queryClient: QueryClient;
}

/**
 * Корень: тема следует за адресом, пока человек её не выбрал (D-144): кабинет —
 * «Сейф», админка и открытые страницы — «Небо». До отрисовки, чтобы не мигала.
 */
function ThemedRoot() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useLayoutEffect(() => syncThemeWithPath(pathname), [pathname]);
  return <Outlet />;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: ThemedRoot,
  notFoundComponent: NotFoundPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: webPath("login"),
  beforeLoad: () => {
    if (session.hasSession()) throw redirect({ to: webPath("home") });
  },
  component: LoginPage,
});

/** «Снять телефоном»: страница на телефоне по QR — без входа (секрет в «#»). */
const phonePhotoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: webPath("photo"),
  component: PhonePhotoPage,
});

/** Проверка справки «Долга нет» по коду — без входа (цикл 11): адрес печатается на справке. */
const payoffCheckRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: webPath("payoff-check"),
  component: lazyPage(() => import("@/features/payoff/check-page"), "PayoffCheckPage"),
});

/**
 * Только сборка демо (VITE_DEMO_LOGIN=1): вход по ссылке /demo/<кто>. В рабочей
 * сборке условие ложно при сборке — маршрута и куска страницы в ней нет вовсе.
 */
const demoRoutes = import.meta.env.VITE_DEMO_LOGIN === "1" ? [demoLoginRoute(), devUiRoute()] : [];

/** Витрина компонентов веба (цикл 12) — только демо-сборка, пара к /dev/ui приложения. */
function devUiRoute() {
  return createRoute({
    getParentRoute: () => rootRoute,
    path: webDevPath("dev-ui"),
    component: lazyPage(() => import("@/features/dev/ui-page"), "DevUiPage"),
  });
}

function demoLoginRoute() {
  const Page = lazyPage(() => import("@/features/auth/demo-login-page"), "DemoLoginPage");
  const route = createRoute({
    getParentRoute: () => rootRoute,
    path: webDevPath("demo-login"),
    component: function DemoLogin() {
      // ?to=… — страница после входа (цикл 10); проверяет сервер.
      const raw = useSearch({ strict: false }) as Record<string, unknown>;
      const to = typeof raw.to === "string" ? raw.to : undefined;
      return <Page who={route.useParams().who} {...(to ? { to } : {})} />;
    },
  });
  return route;
}

/** Регистрация магазина: за входом, но без меню — у человека ещё нет магазина. */
const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: webPath("register"),
  beforeLoad: () => {
    if (!session.hasSession()) throw redirect({ to: webPath("login") });
  },
  component: RegisterStorePage,
});

/** Всё за входом: боковое меню по ролям и разделы. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: ({ location }) => {
    if (!session.hasSession()) {
      // Вернуться сюда после входа (В-11): мастер договора хранит введённое в адресе.
      rememberReturnTo(location.href);
      throw redirect({ to: webPath("login") });
    }
  },
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("home"),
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
  "admin-moderation": () => (
    <AdminGate>
      <AdminModerationPage />
    </AdminGate>
  ),
  "admin-audit": () => (
    <AdminGate>
      <AdminAuditPage />
    </AdminGate>
  ),
  "admin-notifications": () => (
    <AdminGate>
      <AdminNotificationsPage />
    </AdminGate>
  ),
  "admin-people": () => (
    <AdminGate>
      <AdminPeoplePage />
    </AdminGate>
  ),
  tariffs: () => <TariffsPage />,
  reports: () => <ReportsPage />,
  calculator: () => <CalculatorPage />,
  products: () => <ProductsPage />,
  clients: () => <ClientsPage />,
  today: () => <TodayPage />,
  cash: () => <CashPage />,
  requests: () => <RequestsPage />,
  staff: () => <StaffPage />,
};

/** Разделы, у которых состояние экрана — в адресе (фильтры, день). */
const SECTION_SEARCH: Partial<Record<SectionId, (raw: Record<string, unknown>) => object>> = {
  clients: validateClientsSearch,
  cash: validateCashSearch,
};

const sectionRoutes = SECTIONS.map((section) =>
  createRoute({
    getParentRoute: () => appRoute,
    path: section.path,
    ...(SECTION_SEARCH[section.id] ? { validateSearch: SECTION_SEARCH[section.id] } : {}),
    // Прежний список «Рассрочки» убран (D-156): закладки и старые ссылки — в «Покупатели».
    ...(section.id === "contracts"
      ? {
          beforeLoad: () => {
            throw redirect({ to: webPath("clients") as never, replace: true });
          },
        }
      : {}),
    component: SECTION_PAGES[section.id] ?? (() => <SectionPage id={section.id} />),
  }),
);

// «Придёт по графику» (цикл 11): столбики и платежи периода — ?view=&from=&to=
// (адрес разбирает сам экран, как мастер договора).
const forecastRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("today-forecast"),
  component: () => <ForecastPage />,
});

const newTariffRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("tariff-new"),
  component: () => <TariffEditorPage />,
});

const newProductRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("product-new"),
  component: () => <ProductEditorPage />,
});

const importRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("product-import"),
  component: () => <ImportPage />,
});

const importDoneRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("product-import-done"),
  component: function ImportById() {
    const { importId } = importDoneRoute.useParams();
    return <ImportPage id={importId} />;
  },
});

const photosRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("product-photos"),
  component: () => <PhotosPage />,
});

const editProductRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("product"),
  component: function EditProduct() {
    const { productId } = editProductRoute.useParams();
    return <ProductEditorPage id={productId} />;
  },
});

const clientImportRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("client-import"),
  component: () => <ClientImportPage />,
});

const newClientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("client-new"),
  component: function NewClient() {
    // Из мастера договора (?for=contract): набранное в поиске — в форму, после
    // сохранения — обратно в договор с этим клиентом и прежним выбором товара.
    const raw = useSearch({ strict: false }) as Record<string, unknown>;
    const navigate = useNavigate();
    if (raw.for !== "contract") return <ClientNewPage />;
    const { draft: _d, step: _s, method: _m, client: _c, ...wizard } = validateWizardSearch(raw);
    // Назад — на шаг «Клиент»: там видно, если паспорт ещё не вписан.
    const back = (client?: string) =>
      void navigate({
        to: webPath("contract-new"),
        search: { ...wizard, ...(client ? { client } : {}), step: "client" },
        replace: true,
      });
    return (
      <ClientNewPage
        query={typeof raw.q === "string" ? raw.q.slice(0, 100) : ""}
        onChosen={(id) => back(id)}
        onBack={() => back()}
      />
    );
  },
});

const clientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("client"),
  component: function ClientById() {
    const { personId } = clientRoute.useParams();
    return <ClientCardPage key={personId} id={personId} />;
  },
});

/** Мастер договора: выбор до черновика — в адресе, черновик — ?draft=… (D-075). */
const newContractRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("contract-new"),
  component: function NewContract() {
    // Адрес разбирается здесь, а не validateSearch: схема поиска одного маршрута
    // поменяла бы типы ссылок всего приложения.
    const raw = useSearch({ strict: false }) as Record<string, unknown>;
    return <ContractNewPage search={validateWizardSearch(raw)} />;
  },
});

const contractRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("contract"),
  component: function ContractById() {
    const { contractId } = contractRoute.useParams();
    return <ContractCardPage key={contractId} id={contractId} />;
  },
});

// Операция над договором (E1.9): /contracts/:id/change/forgive и т. д.
const operationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("contract-operation"),
  component: function ContractOperation() {
    const { contractId, screen } = operationRoute.useParams();
    const known = (OPERATION_SCREENS as readonly string[]).includes(screen);
    return known ? (
      <OperationPage
        key={`${contractId}-${screen}`}
        id={contractId}
        screen={screen as OperationScreen}
      />
    ) : (
      <ContractCardPage key={contractId} id={contractId} />
    );
  },
});

const adminOrgRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("admin-org"),
  component: function AdminOrg() {
    const { orgId } = adminOrgRoute.useParams();
    return (
      <AdminGate>
        <AdminOrgPage id={orgId} />
      </AdminGate>
    );
  },
});

const adminPersonRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("admin-person"),
  component: function AdminPerson() {
    const { personId } = adminPersonRoute.useParams();
    return (
      <AdminGate>
        <AdminPersonPage id={personId} />
      </AdminGate>
    );
  },
});

const editTariffRoute = createRoute({
  getParentRoute: () => appRoute,
  path: webPath("tariff"),
  component: function EditTariff() {
    const { tariffId } = editTariffRoute.useParams();
    return <TariffEditorPage id={tariffId} />;
  },
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  registerRoute,
  phonePhotoRoute,
  payoffCheckRoute,
  ...demoRoutes,
  appRoute.addChildren([
    homeRoute,
    ...sectionRoutes,
    forecastRoute,
    newTariffRoute,
    editTariffRoute,
    newProductRoute,
    importRoute,
    importDoneRoute,
    photosRoute,
    editProductRoute,
    newClientRoute,
    clientImportRoute,
    clientRoute,
    newContractRoute,
    contractRoute,
    operationRoute,
    adminOrgRoute,
    adminPersonRoute,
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
    // Раздел не загрузился (нет сети) или упал — наша карточка, а не «Something went wrong».
    defaultErrorComponent: RouteError,
    scrollRestoration: true,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
