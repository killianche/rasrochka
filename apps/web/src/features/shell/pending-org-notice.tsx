// Магазин «на проверке» (03 US-02, 05): работать в кабинете можно сразу, а
// запрос истории клиента в других магазинах откроется после проверки.
import { Clock } from "lucide-react";
import { useMe } from "./me-context";

export function PendingOrgNotice() {
  const me = useMe();
  const active = me.activeOrg;
  const status = me.orgs.find((org) => org.orgId === active?.orgId)?.status;
  if (status !== "pending") return null;
  return (
    <div
      role="status"
      className="flex items-start gap-sm rounded-lg bg-warning-soft px-lg py-md text-small text-warning-ink"
    >
      <span className="flex h-(--line-height-small) shrink-0 items-center">
        <Clock className="size-icon-sm" aria-hidden="true" />
      </span>
      <span>
        <span className="text-small-strong">Магазин на проверке.</span> Работать в кабинете можно
        уже сейчас. Запрос истории клиента откроется после проверки.
      </span>
    </div>
  );
}
