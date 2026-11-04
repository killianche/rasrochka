// «Клиенты» (03 §1.5, 08 §3): поиск по ФИО (Ӏ = I = 1 = l) и цифрам
// телефона, список своих клиентов, «Добавить клиента» — владельцу и продавцу.
// Паспорт в строке — только маской.
import { formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Plus, Search, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { useCan } from "@/access/can";
import { clientsQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fullName, initials } from "./client-form";

export function ClientsPage() {
  const canCreate = useCan("clients.create");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const clients = useInfiniteQuery(clientsQueryOptions(q));
  const items = clients.data?.pages.flatMap((p) => p.items);
  const total = clients.data?.pages[0]?.total ?? 0;

  const add = canCreate ? (
    <Link to="/clients/new" className={buttonVariants({ variant: "primary" })}>
      <Plus className="size-icon-md" aria-hidden="true" />
      {t.clients.add}
    </Link>
  ) : null;

  return (
    <Page title={t.sections.clients.title}>
      <div className="flex flex-col gap-lg">
        <div className="flex flex-wrap items-center gap-md">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label={t.clients.list.searchLabel}
              placeholder={t.clients.list.searchPlaceholder}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="pl-xxxl"
            />
          </div>
          {add}
        </div>
        {items === undefined ? (
          clients.isError ? (
            <ErrorState
              error={clients.error}
              onRetry={() => void clients.refetch()}
              retrying={clients.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : items.length === 0 ? (
          <StateCard
            icon={Users}
            title={q ? t.common.nothingFound : t.sections.clients.empty.title}
          >
            <p>{q ? t.clients.list.notFoundText : t.sections.clients.empty.text}</p>
          </StateCard>
        ) : (
          <>
            <p className="text-small text-mute" aria-live="polite">
              {t.clients.list.total(total)}
            </p>
            <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
              {items.map((c) => (
                <li key={c.id} className="border-b border-hairline last:border-b-0">
                  <Link
                    to="/clients/$personId"
                    params={{ personId: c.id }}
                    className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
                  >
                    <span
                      className="grid size-touch shrink-0 place-items-center rounded-full bg-brand-soft text-small-strong text-brand-soft-ink"
                      aria-hidden="true"
                    >
                      {initials(c)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                      <span className="text-body-strong">{fullName(c)}</span>
                      <span className="text-small text-mute tabular">
                        {[
                          c.phone ? formatPhoneE164(c.phone) : null,
                          c.passportMasked ?? t.clients.list.noPassport,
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
            {clients.hasNextPage ? (
              <Button
                variant="soft"
                onClick={() => void clients.fetchNextPage()}
                disabled={clients.isFetchingNextPage}
              >
                {clients.isFetchingNextPage ? t.common.loading : t.clients.list.more}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}
