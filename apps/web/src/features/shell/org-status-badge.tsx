// Статус магазина рядом с названием: только если он не «работает».
import type { OrgMembership } from "@/api/adapter";
import { cn } from "@/lib/utils";

const LABEL: Record<Exclude<OrgMembership["status"], "active">, string> = {
  pending: "На проверке",
  suspended: "Приостановлен",
  blocked: "Заблокирован",
  rejected: "Заявка отклонена",
};

export function OrgStatusBadge({ status }: { status: OrgMembership["status"] }) {
  if (status === "active") return null;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-sm py-xxs text-caption",
        status === "pending"
          ? "bg-warning-soft text-warning-ink"
          : "bg-danger-soft text-danger-ink",
      )}
    >
      {LABEL[status]}
    </span>
  );
}
