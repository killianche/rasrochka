// Магазин и роль в меню. Несколько магазинов — переключатель (POST
// /v1/auth/switch-org): новый access с магазином и ролью, профиль перечитывается.
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ORG_ROLE_LABEL, PLATFORM_ROLE_LABEL } from "@/access/sections";
import { meQueryOptions, type OrgMembership, selectOrg } from "@/api/adapter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronsUpDown } from "@/components/ui/icons";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "./me-context";
import { OrgStatusBadge } from "./org-status-badge";

const cardClass = "flex w-full items-center gap-sm rounded-lg bg-surface px-md py-sm text-left";
/** В шапке телефона — без плашки: строка с магазином, чтобы шапка была одной строкой. */
const compactClass = "flex w-full min-h-touch items-center gap-sm rounded-md px-xs text-left";

/** Название и роль; статус магазина — во второй строке, чтобы не съедать название. */
function CardText({
  title,
  subtitle,
  status,
}: {
  title: string;
  subtitle: string;
  status?: OrgMembership["status"] | undefined;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-body-strong">{title}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xxs">
        <span className="truncate text-small text-mute">{subtitle}</span>
        {status ? <OrgStatusBadge status={status} /> : null}
      </span>
    </span>
  );
}

export function OrgSwitcher({ compact = false }: { compact?: boolean }) {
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
  const activeStatus = me.orgs.find((org) => org.orgId === active?.orgId)?.status;
  const platformLabel = me.platformRole ? PLATFORM_ROLE_LABEL[me.platformRole] : null;
  const title =
    active?.name ?? (platformLabel ? t.shell.orgSwitcher.platformAdmin : t.shell.orgSwitcher.noOrg);
  const subtitle = active ? ORG_ROLE_LABEL[active.role] : (platformLabel ?? "");

  if (me.orgs.length <= 1 && (active !== null || me.orgs.length === 0)) {
    return (
      <div className={compact ? compactClass : cardClass}>
        <CardText title={title} subtitle={subtitle} status={activeStatus} />
      </div>
    );
  }

  const message = failureText(switchOrg.error, 0);
  return (
    <div className="flex flex-col gap-xs">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={`${compact ? compactClass : cardClass} cursor-pointer hover:bg-surface-pressed disabled:cursor-wait`}
          disabled={switchOrg.isPending}
        >
          <CardText title={title} subtitle={subtitle} status={activeStatus} />
          <ChevronsUpDown className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t.shell.orgSwitcher.stores}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={active?.orgId ?? ""}
            onValueChange={(orgId) => {
              if (orgId !== active?.orgId) switchOrg.mutate(orgId);
            }}
          >
            {me.orgs.map((org) => (
              <DropdownMenuRadioItem
                key={org.orgId}
                value={org.orgId}
                disabled={org.status === "blocked"}
              >
                <CardText
                  title={org.name}
                  subtitle={ORG_ROLE_LABEL[org.role]}
                  status={org.status}
                />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {message ? <FormAlert>{message}</FormAlert> : null}
    </div>
  );
}
