// Магазин и роль в меню. Несколько магазинов — переключатель (POST
// /v1/auth/switch-org): новый access с магазином и ролью, профиль перечитывается.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown } from "lucide-react";
import { ORG_ROLE_LABEL, PLATFORM_ROLE_LABEL } from "@/access/sections";
import { meQueryOptions, selectOrg } from "@/api/adapter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "./me-context";
import { OrgStatusBadge } from "./org-status-badge";

const cardClass = "flex w-full items-center gap-sm rounded-lg bg-surface px-md py-sm text-left";

function CardText({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-body-strong">{title}</span>
      <span className="truncate text-small text-mute">{subtitle}</span>
    </span>
  );
}

export function OrgSwitcher() {
  const me = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const switchOrg = useMutation({
    mutationFn: selectOrg,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey });
      await navigate({ to: "/" });
    },
  });

  const active = me.activeOrg;
  const platformLabel = me.platformRole ? PLATFORM_ROLE_LABEL[me.platformRole] : null;
  const title = active?.name ?? (platformLabel ? "Админка платформы" : "Магазин не выбран");
  const subtitle = active ? ORG_ROLE_LABEL[active.role] : (platformLabel ?? "");

  if (me.orgs.length <= 1 && (active !== null || me.orgs.length === 0)) {
    return (
      <div className={cardClass}>
        <CardText title={title} subtitle={subtitle} />
      </div>
    );
  }

  const message = failureText(switchOrg.error, 0);
  return (
    <div className="flex flex-col gap-xs">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={`${cardClass} cursor-pointer hover:bg-surface-pressed disabled:cursor-wait`}
          disabled={switchOrg.isPending}
        >
          <CardText title={title} subtitle={subtitle} />
          <ChevronsUpDown className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Магазины</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={active?.orgId ?? ""}
            onValueChange={(orgId) => {
              if (orgId !== active?.orgId) switchOrg.mutate(orgId);
            }}
          >
            {me.orgs.map((org) => (
              <DropdownMenuRadioItem key={org.orgId} value={org.orgId}>
                <CardText title={org.name} subtitle={ORG_ROLE_LABEL[org.role]} />
                <OrgStatusBadge status={org.status} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {message ? <FormAlert>{message}</FormAlert> : null}
    </div>
  );
}
