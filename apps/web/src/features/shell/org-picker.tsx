// Выбор магазина после входа, если человек работает в нескольких — или если
// его магазин закрыли. Заблокированный магазин виден, но не выбирается (Б-1):
// владельцу — причина от админа платформы.
import type { UseMutationResult } from "@tanstack/react-query";
import { ChevronRight, LogOut } from "lucide-react";
import { ORG_ROLE_LABEL } from "@/access/sections";
import { type OrgMembership, signOut } from "@/api/adapter";
import { Button } from "@/components/ui/button";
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
  const lead =
    open.length === 0
      ? "Магазин, в котором вы работаете, заблокирован администрацией платформы."
      : lostOrg === "auth.org_blocked"
        ? "Магазин, в котором вы работали, заблокирован администрацией платформы. Выберите другой."
        : lostOrg === "auth.org_forbidden"
          ? "Вас больше нет среди сотрудников прежнего магазина. Выберите другой."
          : "Вы работаете в нескольких магазинах.";
  return (
    <AuthLayout>
      <StepHeader title={open.length === 0 ? "Магазин недоступен" : "Выберите магазин"}>
        {lead}
      </StepHeader>
      <ul className="rise flex flex-col overflow-hidden rounded-lg bg-surface [--rise-step:1]">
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
                    <span className="text-small text-mute">Причина: «{org.reviewNote}»</span>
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
      {open.length === 0 ? (
        <p className="text-small text-mute">
          Если это ошибка, напишите в поддержку платформы. Договоры и платежи клиентов магазина
          сохранены.
        </p>
      ) : null}
      {message ? <FormAlert>{message}</FormAlert> : null}
      <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
        <LogOut aria-hidden="true" />
        Выйти
      </Button>
    </AuthLayout>
  );
}
