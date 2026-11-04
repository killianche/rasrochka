// Админка — только с действующей ролью платформы (после второго шага);
// остальным — «Нет доступа» с объяснением, а не пустой экран. Права на
// действия всё равно проверяет сервер.
import type { ReactNode } from "react";
import { canAccess, sectionById } from "@/access/sections";
import { NoAccess } from "@/features/sections/no-access";
import { useMe } from "@/features/shell/me-context";

export function AdminGate({ children }: { children: ReactNode }) {
  const me = useMe();
  if (!canAccess(me, "admin-orgs")) return <NoAccess section={sectionById("admin-orgs")} />;
  return children;
}
