// Результат проверки магазина у его сотрудников (03 US-02, 05, D-070): на
// проверке — работать можно; отклонён или приостановлен — только смотреть,
// владельцу — причина от админа платформы. Работает — плашки нет.
import { CircleAlert, Clock } from "lucide-react";
import { useMe } from "./me-context";

export function PendingOrgNotice() {
  const me = useMe();
  const active = me.activeOrg;
  const org = me.orgs.find((o) => o.orgId === active?.orgId);
  if (org === undefined || org.status === "active" || org.status === "blocked") return null;

  if (org.status === "pending") {
    return (
      <Notice tone="warning" icon={Clock}>
        <span className="text-small-strong">Магазин на проверке.</span> Работать в кабинете можно
        уже сейчас. Запрос истории клиента откроется после проверки.
      </Notice>
    );
  }
  const owner = active?.role === "owner";
  return (
    <Notice tone="danger" icon={CircleAlert}>
      <span className="text-small-strong">
        {org.status === "rejected" ? "Заявка магазина отклонена." : "Магазин приостановлен."}
      </span>{" "}
      {owner && org.reviewNote ? <>Причина: «{org.reviewNote}». </> : null}
      Данные можно смотреть, менять нельзя.{" "}
      {owner
        ? "Если причина устранена — напишите в поддержку платформы, магазин проверят снова."
        : "Подробности — у владельца магазина."}
    </Notice>
  );
}

function Notice({
  tone,
  icon: Icon,
  children,
}: {
  tone: "warning" | "danger";
  icon: typeof Clock;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={`flex items-start gap-sm rounded-lg px-lg py-md text-small ${
        tone === "warning" ? "bg-warning-soft text-warning-ink" : "bg-danger-soft text-danger-ink"
      }`}
    >
      <span className="flex h-(--line-height-small) shrink-0 items-center">
        <Icon className="size-icon-sm" aria-hidden="true" />
      </span>
      <span>{children}</span>
    </div>
  );
}

/** Можно ли менять данные выбранного магазина: работает или на проверке. */
export function useOrgWritable(): boolean {
  const me = useMe();
  const status = me.orgs.find((o) => o.orgId === me.activeOrg?.orgId)?.status;
  return status === undefined || status === "active" || status === "pending";
}
