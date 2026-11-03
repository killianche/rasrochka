// «/» — первый доступный раздел: «Сегодня» для сотрудника, проверка магазинов
// для админа платформы; доступных нет — «Нет доступа» с объяснением.
import { Navigate } from "@tanstack/react-router";
import { homePath } from "@/access/sections";
import { useMe } from "@/features/shell/me-context";
import { NoAccess } from "./no-access";

export function HomePage() {
  const path = homePath(useMe());
  return path === null ? <NoAccess /> : <Navigate to={path} replace />;
}
