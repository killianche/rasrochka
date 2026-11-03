// Выбор магазина после входа, если человек работает в нескольких.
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
}: {
  orgs: OrgMembership[];
  choose: UseMutationResult<void, Error, string>;
}) {
  const message = failureText(choose.error, 0);
  return (
    <AuthLayout>
      <StepHeader title="Выберите магазин">Вы работаете в нескольких магазинах.</StepHeader>
      <ul className="rise flex flex-col overflow-hidden rounded-lg bg-surface [--rise-step:1]">
        {orgs.map((org) => (
          <li key={org.orgId} className="border-b border-hairline last:border-b-0">
            <button
              type="button"
              disabled={choose.isPending}
              onClick={() => choose.mutate(org.orgId)}
              className="flex min-h-row w-full cursor-pointer items-center gap-md px-lg py-md text-left hover:bg-surface-pressed disabled:cursor-wait"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-strong">{org.name}</span>
                <span className="text-small text-mute">{ORG_ROLE_LABEL[org.role]}</span>
              </span>
              <OrgStatusBadge status={org.status} />
              <ChevronRight className="size-icon-md text-mute" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {message ? <FormAlert>{message}</FormAlert> : null}
      <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
        <LogOut aria-hidden="true" />
        Выйти
      </Button>
    </AuthLayout>
  );
}
