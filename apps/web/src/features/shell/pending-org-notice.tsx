// Результат проверки магазина у его сотрудников (03 US-02, 05, D-070): на
// проверке — работать можно; отклонён или приостановлен — только смотреть,
// владельцу — причина от админа платформы. Работает — плашки нет.
import { t } from "@rasrochka/texts";
import { useRoleCan } from "@/access/can";
import { CircleAlert, Clock } from "@/components/ui/icons";
import { useMe } from "./me-context";

/** Можно ли менять данные выбранного магазина: работает или на проверке. */
export { useOrgWritable } from "@/access/can";

export function PendingOrgNotice() {
  const me = useMe();
  // Причину и путь «напишите в поддержку» видит тот, кто управляет магазином (владелец).
  const owner = useRoleCan("org.reviewNote");
  const active = me.activeOrg;
  const org = me.orgs.find((o) => o.orgId === active?.orgId);
  if (org === undefined || org.status === "active" || org.status === "blocked") return null;

  if (org.status === "pending") {
    return (
      <Notice tone="warning" icon={Clock}>
        <span className="text-small-strong">{t.shell.orgNotice.pendingTitle}</span>{" "}
        {t.shell.orgNotice.pendingText}
      </Notice>
    );
  }
  return (
    <Notice tone="danger" icon={CircleAlert}>
      <span className="text-small-strong">
        {org.status === "rejected"
          ? t.shell.orgNotice.rejectedTitle
          : t.shell.orgNotice.suspendedTitle}
      </span>{" "}
      {owner && org.reviewNote ? <>{t.common.reasonQuoted(org.reviewNote)}. </> : null}
      {t.shell.orgNotice.readOnly}{" "}
      {owner ? t.shell.orgNotice.ownerHelp : t.shell.orgNotice.staffHelp}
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
