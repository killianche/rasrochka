// Кто работает в маршрутах магазина: сотрудник выбранного магазина в
// бизнес-кабинете и его роль (03 §2). RLS отделяет магазины друг от друга,
// а права ролей — матрица @rasrochka/rules через config.action маршрута
// (http/permissions.ts; CLAUDE.md: «RLS + проверка прав»).

import { t } from "@rasrochka/texts";
import type { RequestAuth } from "../auth/service";
import { ApiError } from "./errors";

export type OrgRole = NonNullable<RequestAuth["role"]>;

export interface Staff {
  orgId: string;
  userId: string;
  role: OrgRole;
}

/** Сотрудник выбранного магазина; иначе 403 «выберите магазин». */
export function staffOf(auth: RequestAuth): Staff {
  if (auth.surface !== "business" || auth.orgId === null || auth.role === null) {
    throw new ApiError(403, "org.required", t.api.org.required);
  }
  return { orgId: auth.orgId, userId: auth.userId, role: auth.role };
}
