// Статус магазина рядом с названием: только если он не «работает». Вид — общая
// пилюля статуса (цикл 12, STATUS_LOOK.org), а не свой цвет.
import type { OrgMembership } from "@/api/adapter";
import { StatusPill } from "@/components/ui/status-pill";

export function OrgStatusBadge({ status }: { status: OrgMembership["status"] }) {
  if (status === "active") return null;
  return <StatusPill kind="org" status={status} className="shrink-0" />;
}
