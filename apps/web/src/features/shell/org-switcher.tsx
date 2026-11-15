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
import { Check, ChevronsUpDown } from "@/components/ui/icons";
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

/**
 * Магазин и смена магазина. `inline` — для листа «Ещё» на телефоне (15.11.2026, шапки
 * там нет): магазины списком кнопок, без выпадающего меню — оно не встаёт поверх
 * родного <dialog>. `onSwitched` — лист закрывается после смены.
 */
export function OrgSwitcher({
  compact = false,
  inline = false,
  onSwitched,
}: {
  compact?: boolean;
  inline?: boolean;
  onSwitched?: () => void;
}) {
  const me = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const switchOrg = useMutation({
    mutationFn: selectOrg,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey });
      await navigate({ to: webPath("home") });
      onSwitched?.();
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
  if (inline) {
    return (
      <div className="flex flex-col gap-xs">
        <ul aria-label={t.shell.orgSwitcher.stores} className="card flex flex-col py-xxs">
          {me.orgs.map((org) => {
            const current = org.orgId === active?.orgId;
            return (
              <li key={org.orgId}>
                <button
                  type="button"
                  aria-pressed={current}
                  disabled={org.status === "blocked" || switchOrg.isPending}
                  onClick={() => {
                    if (!current) switchOrg.mutate(org.orgId);
                  }}
                  className="flex min-h-touch w-full cursor-pointer items-center gap-md px-md py-xs text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <OrgLogo name={org.name} compact />
                  <CardText
                    title={org.name}
                    subtitle={ORG_ROLE_LABEL[org.role]}
                    status={org.status}
                  />
                  {current ? (
                    <Check className="size-icon-md shrink-0 text-brand" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        {message ? <FormAlert>{message}</FormAlert> : null}
      </div>
    );
  }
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
