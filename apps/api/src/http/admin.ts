// Кто работает в админке платформы: роль платформы после второго шага (TOTP).
// Смотрят все роли платформы, решения по магазинам — superadmin и moderator
// (D-071). Тот же запрет держит функция базы review_org.
import type { PlatformRole, RequestAuth } from "../auth/service";
import { ApiError } from "./errors";

export const REVIEWERS: readonly PlatformRole[] = ["superadmin", "moderator"];

export function adminOf(auth: RequestAuth, roles?: readonly PlatformRole[]): PlatformRole {
  if (auth.secondStep === "required") {
    throw new ApiError(403, "auth.second_step_required", "Подтвердите вход кодом из приложения");
  }
  const role = auth.platformRole ?? null;
  if (role === null) {
    throw new ApiError(403, "admin.forbidden", "Раздел — для администраторов платформы");
  }
  if (roles !== undefined && !roles.includes(role)) {
    throw new ApiError(
      403,
      "admin.reviewer_only",
      "Решения по магазинам принимают администратор и модератор платформы",
    );
  }
  return role;
}
