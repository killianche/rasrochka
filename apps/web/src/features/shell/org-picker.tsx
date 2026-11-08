// Выбор магазина после входа, если человек работает в нескольких — или если
// его магазин закрыли. Заблокированный магазин виден, но не выбирается (Б-1):
// владельцу — причина от админа платформы.
import { t } from "@rasrochka/texts";
import type { UseMutationResult } from "@tanstack/react-query";
import { ORG_ROLE_LABEL } from "@/access/sections";
import { type OrgMembership, signOut } from "@/api/adapter";
import { Button } from "@/components/ui/button";
import { ChevronRight, LogOut } from "@/components/ui/icons";
import { AuthLayout, StepHeader } from "@/features/auth/auth-layout";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { OrgStatusBadge } from "./org-status-badge";

export function OrgPicker({
  orgs,
  choose,
  lostOrg = null,
}: {
  orgs: OrgMembership[];
  choose: UseMutationResult<void, Error, string>;
  /** Код ответа API, если магазин из прошлого входа закрыт. */
  lostOrg?: string | null;
}) {
  const message = failureText(choose.error, 0);
  const open = orgs.filter((org) => org.status !== "blocked");
  // Других магазинов нет, а этот закрыли или отключили (E1.8) — причина и «Выйти».
  const none = orgs.length === 0;
  const lead =
    none && lostOrg === "auth.org_forbidden"
      ? t.shell.orgPicker.lostForbiddenNone
      : open.length === 0
        ? t.shell.orgPicker.allBlocked
        : lostOrg === "auth.org_blocked"
          ? t.shell.orgPicker.lostBlocked
          : lostOrg === "auth.org_forbidden"
            ? t.shell.orgPicker.lostForbidden
            : t.shell.orgPicker.several;
  return (
    <AuthLayout>
      <StepHeader
        title={
          none && lostOrg === "auth.org_forbidden"
            ? t.shell.orgPicker.lostTitle
            : open.length === 0
              ? t.shell.orgPicker.unavailableTitle
              : t.shell.orgPicker.chooseTitle
        }
      >
        {lead}
      </StepHeader>
      <ul
        hidden={none}
        className="rise flex flex-col overflow-hidden rounded-lg bg-surface [--rise-step:1]"
      >
        {orgs.map((org) => {
          const blocked = org.status === "blocked";
          return (
            <li key={org.orgId} className="border-b border-hairline last:border-b-0">
              <button
                type="button"
                disabled={choose.isPending || blocked}
                aria-disabled={blocked || undefined}
                onClick={() => choose.mutate(org.orgId)}
                className="flex min-h-row w-full cursor-pointer items-center gap-md px-lg py-md text-left hover:bg-surface-pressed disabled:cursor-wait aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={`truncate text-body-strong ${blocked ? "text-mute" : ""}`}>
                    {org.name}
                  </span>
                  <span className="text-small text-mute">{ORG_ROLE_LABEL[org.role]}</span>
                  {blocked && org.reviewNote ? (
                    <span className="text-small text-mute">
                      {t.common.reasonQuoted(org.reviewNote)}
                    </span>
                  ) : null}
                </span>
                <OrgStatusBadge status={org.status} />
                {blocked ? null : (
                  <ChevronRight className="size-icon-md text-mute" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {open.length === 0 && !none ? (
        <p className="text-small text-mute">{t.shell.orgPicker.blockedHelp}</p>
      ) : null}
      {message ? <FormAlert>{message}</FormAlert> : null}
      <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
        <LogOut aria-hidden="true" />
        {t.common.logout}
      </Button>
    </AuthLayout>
  );
}
