// Магазин и роль в меню. Несколько магазинов — переключатель (POST
// /v1/auth/switch-org): новый access с магазином и ролью, профиль перечитывается.
import { webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ORG_ROLE_LABEL, PLATFORM_ROLE_LABEL } from "@/access/sections";
import { meQueryOptions, type OrgMembership, selectOrg } from "@/api/adapter";
import { initialsOf } from "@/components/ui/avatar";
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
import { cn } from "@/lib/utils";
import { useMe } from "./me-context";
import { OrgStatusBadge } from "./org-status-badge";

// Редизайн 10.11.2026 (§4): знак магазина — квадрат с инициалами на brand (40 в
// меню, 32 в шапке телефона), рядом название; в шапке — без роли, одной строкой.
const cardClass =
  "flex w-full min-h-touch items-center gap-md rounded-md px-xs py-xs text-left outline-none focus-visible:ring-2 focus-visible:ring-brand";
const compactClass =
  "flex min-w-0 max-w-full min-h-touch items-center gap-sm rounded-md px-xxs text-left outline-none focus-visible:ring-2 focus-visible:ring-brand";

/** Знак магазина: свои инициалы на brand, без загрузки файлов. */
export function OrgLogo({ name, compact = false }: { name: string; compact?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-md bg-brand-soft text-brand-soft-ink",
        compact
          ? "size-touch max-w-avatar-cap max-h-avatar-cap text-caption"
          : "size-avatar max-w-avatar-cap max-h-avatar-cap text-small-strong",
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Название и роль; статус магазина — во второй строке, чтобы не съедать название. */
function CardText({
  title,
  subtitle,
  status,
  compact = false,
}: {
  title: string;
  subtitle: string;
  status?: OrgMembership["status"] | undefined;
  compact?: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span
        className={cn("text-body-strong", compact ? "truncate" : "line-clamp-2 wrap-break-word")}
      >
        {title}
      </span>
      {/* В шапке телефона роль не пишем; статус магазина (на проверке) — остаётся. */}
      {compact && !status ? null : (
        <span className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xxs">
          {compact ? null : <span className="truncate text-small text-mute">{subtitle}</span>}
          {status && status !== "active" ? <OrgStatusBadge status={status} /> : null}
        </span>
      )}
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
      await navigate({ to: webPath("home") });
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
        {active ? <OrgLogo name={active.name} compact={compact} /> : null}
        <CardText title={title} subtitle={subtitle} status={activeStatus} compact={compact} />
      </div>
    );
  }

  const message = failureText(switchOrg.error, 0);
  return (
    <div className="flex flex-col gap-xs">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={`${compact ? compactClass : cardClass} cursor-pointer hover:bg-surface-2 disabled:cursor-wait`}
          disabled={switchOrg.isPending}
        >
          {active ? <OrgLogo name={active.name} compact={compact} /> : null}
          <CardText title={title} subtitle={subtitle} status={activeStatus} compact={compact} />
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
