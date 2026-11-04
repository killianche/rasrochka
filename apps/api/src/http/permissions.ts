// Права — по матрице «действие → роли» из @rasrochka/rules (та же у веба и
// базы). Маршрут объявляет действие в config.action, проверку делает этот хук
// до обработчика. Маршрут под /v1/org или /v1/admin без действия не
// регистрируется — приложение не запустится (и это ловит тест
// test/permissions.test.ts). Сам маршрут ролей не сравнивает.
import {
  type Action,
  canOrg,
  canPlatform,
  isOrgAction,
  ORG_ACTION_NEEDS,
  type OrgAction,
  orgCan,
  type PlatformAction,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { FastifyInstance, FastifyRequest, onRequestHookHandler } from "fastify";
import { authOf } from "../auth/authenticate";
import type { RequestAuth } from "../auth/service";
import { ApiError } from "./errors";
import { staffOf } from "./staff";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Действие из матрицы прав; обязательно для /v1/org/* и /v1/admin/*. */
    action?: Action;
  }
  interface FastifyInstance {
    /** Все маршруты и их действия — для теста «нет маршрута мимо матрицы». */
    routeActions: RouteAction[];
  }
}

export interface RouteAction {
  method: string;
  url: string;
  action: Action | null;
}

/** Адреса, где действие обязательно. */
export const GUARDED_URL = /^\/v1\/(org|admin)(\/|$)/;

/**
 * Сотрудник выбранного магазина с ролью, которой разрешено действие, и
 * статус магазина позволяет то, что действие требует (ORG_ACTION_NEEDS):
 * «только чтение» — по таблице правил, а не по методу запроса.
 */
export function requireOrgAction(auth: RequestAuth, action: OrgAction) {
  const staff = staffOf(auth);
  if (!canOrg(staff.role, action)) {
    throw new ApiError(403, "org.role_forbidden", t.domain.deniedBy(action), { action });
  }
  const status = auth.orgStatus ?? null;
  if (status !== null && !orgCan(status, ORG_ACTION_NEEDS[action])) {
    throw new ApiError(
      403,
      "org.read_only",
      status === "rejected" ? t.api.org.readOnlyRejected : t.api.org.readOnlySuspended,
      { action },
    );
  }
  return staff;
}

/** Админ платформы после второго шага с ролью, которой разрешено действие. */
export function requirePlatformAction(auth: RequestAuth, action: PlatformAction) {
  if (auth.secondStep === "required") {
    throw new ApiError(403, "auth.second_step_required", t.api.auth.secondStepRequired);
  }
  const role = auth.platformRole ?? null;
  if (role === null) throw new ApiError(403, "admin.forbidden", t.api.admin.forbidden);
  if (!canPlatform(role, action)) {
    throw new ApiError(403, "admin.role_forbidden", t.domain.deniedBy(action), { action });
  }
  return role;
}

/** Хук onRoute: проверка действия до чтения тела и обработчика. */
export function registerPermissions(app: FastifyInstance): void {
  const routes: RouteAction[] = [];
  app.decorate("routeActions", routes);
  app.addHook("onRoute", (route) => {
    const action = route.config?.action;
    for (const method of [route.method].flat()) {
      routes.push({ method, url: route.url, action: action ?? null });
    }
    if (action === undefined) {
      if (GUARDED_URL.test(route.url)) {
        throw new Error(`маршрут ${route.method} ${route.url} без config.action (матрица прав)`);
      }
      return;
    }
    const check = async (request: FastifyRequest) => {
      const auth = authOf(request);
      if (isOrgAction(action)) requireOrgAction(auth, action);
      else requirePlatformAction(auth, action);
    };
    // onRequest — до чтения и разбора тела: кто не может действовать, не
    // заставит сервер разбирать его запрос. Хуки плагина (authenticate) идут
    // раньше хуков маршрута; хук маршрута с authenticate — тоже раньше нашего.
    const before = route.onRequest;
    route.onRequest = [
      ...(before === undefined ? [] : Array.isArray(before) ? before : [before]),
      check as unknown as onRequestHookHandler,
    ] as typeof route.onRequest;
  });
}
