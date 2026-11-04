// Админка → «Магазины» (08 §3, 12 §5): заявки на проверку (старые сверху) или
// все магазины, поиск по названию и ИНН. Строка открывает карточку магазина.
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronRight, Search, Store } from "lucide-react";
import { useEffect, useState } from "react";
import { type AdminOrgFilter, adminOrgsOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Input } from "@/components/ui/input";
import { OrgStatusBadge } from "@/features/shell/org-status-badge";
import { formatDate, ORGS_PATH, prettyPhone } from "./words";

const FILTERS: Array<{ value: AdminOrgFilter; label: string }> = [
  { value: "pending", label: "Заявки" },
  { value: "all", label: "Все" },
  { value: "active", label: "Работают" },
  { value: "blocked", label: "Заблокированы" },
  { value: "rejected", label: "Отклонены" },
];

const isFilter = (v: unknown): v is AdminOrgFilter => FILTERS.some((f) => f.value === v);

export function AdminOrgsPage() {
  const search = useSearch({ strict: false }) as { filter?: string };
  const filter: AdminOrgFilter = isFilter(search.filter) ? search.filter : "pending";
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const orgs = useQuery(adminOrgsOptions(filter, q));

  return (
    <Page title="Магазины">
      <div className="flex flex-col gap-lg">
        <fieldset className="flex flex-wrap gap-sm">
          <legend className="sr-only">Какие магазины</legend>
          {FILTERS.map(({ value, label }) => (
            <label
              key={value}
              className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
                filter === value
                  ? "border-brand bg-brand-soft text-brand-soft-ink"
                  : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
              }`}
            >
              <input
                type="radio"
                name="admin-orgs-filter"
                className="sr-only"
                checked={filter === value}
                onChange={() => void navigate({ to: ORGS_PATH, search: { filter: value } })}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Найти магазин"
            placeholder="Название или ИНН"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="pl-xxxl"
          />
        </div>
        {orgs.data === undefined ? (
          orgs.isError ? (
            <ErrorState
              error={orgs.error}
              onRetry={() => void orgs.refetch()}
              retrying={orgs.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : orgs.data.length === 0 ? (
          <StateCard icon={Store} title={q ? "Ничего не нашли" : emptyTitle(filter)}>
            <p>
              {q
                ? "Проверьте название или ИНН."
                : filter === "pending"
                  ? "Новые магазины появятся здесь, как только зарегистрируются."
                  : "Магазинов с таким статусом нет."}
            </p>
          </StateCard>
        ) : (
          <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
            {orgs.data.map((org) => (
              <li key={org.id} className="border-b border-hairline last:border-b-0">
                <Link
                  to="/admin/orgs/$orgId"
                  params={{ orgId: org.id }}
                  className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                    <span className="flex flex-wrap items-center gap-sm">
                      <span className="text-body-strong">{org.name}</span>
                      <OrgStatusBadge status={org.status} />
                    </span>
                    <span className="text-small text-mute tabular">
                      {[
                        org.owner
                          ? `${org.owner.displayName ?? "Владелец"} · ${prettyPhone(org.owner.phone)}`
                          : null,
                        org.inn ? `ИНН ${org.inn}` : null,
                        `с ${formatDate(org.createdAt)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

function emptyTitle(filter: AdminOrgFilter): string {
  return filter === "pending" ? "Заявок на проверку нет" : "Магазинов нет";
}
