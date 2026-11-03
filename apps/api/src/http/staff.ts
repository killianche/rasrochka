// Кто работает в маршрутах магазина: сотрудник выбранного магазина в
// бизнес-кабинете и его роль (03 §2). RLS отделяет магазины друг от друга,
// а права ролей проверяются здесь — в коде (CLAUDE.md: «RLS + проверка прав»).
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
    throw new ApiError(403, "org.required", "Сначала выберите магазин");
  }
  return { orgId: auth.orgId, userId: auth.userId, role: auth.role };
}

/** Только перечисленные роли; текст отказа — что это за действие. */
export function staffWithRole(
  auth: RequestAuth,
  roles: readonly OrgRole[],
  code: string,
  message: string,
): Staff {
  const staff = staffOf(auth);
  if (!roles.includes(staff.role)) throw new ApiError(403, code, message);
  return staff;
}
