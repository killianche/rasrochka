// «Клиенты» (03 §1.5, 08 §3): поиск по ФИО (Ӏ = I = 1 = l) и цифрам
// телефона, список своих клиентов, «Добавить клиента» — владельцу и продавцу.
// Паспорт в строке — только маской.
import { formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { useCan } from "@/access/can";
import { type ClientLetterFilter, clientsQueryOptions } from "@/api/adapter";
import { ClientMark, LetterDot, MarkLegend } from "@/components/client-mark";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox, Radio, SearchInput } from "@/components/ui/field";
import { ArrowDownWideNarrow, ChevronRight, Plus, Users } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { fullName, initials } from "./client-form";

export function ClientsPage() {
  const canCreate = useCan("clients.create");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const [letter, setLetter] = useState<ClientLetterFilter | undefined>(undefined);
  const [hardFirst, setHardFirst] = useState(false);
  const clients = useInfiniteQuery(
    clientsQueryOptions(q, { letter, sort: hardFirst ? "letter" : undefined }),
  );
  const items = clients.data?.pages.flatMap((p) => p.items);
  const total = clients.data?.pages[0]?.total ?? 0;
  const letters = clients.data?.pages[0]?.letters;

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
          <SearchInput
            className="min-w-0 basis-full sm:basis-0 sm:flex-1"
            aria-label={t.clients.list.searchLabel}
            placeholder={t.clients.list.searchPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {add}
        </div>
        {letters && letters.A + letters.B + letters.V + letters.N > 0 ? (
          <LetterFilter
            counts={letters}
            value={letter}
            onChange={setLetter}
            hardFirst={hardFirst}
            onHardFirst={setHardFirst}
          />
        ) : null}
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
            title={q || letter ? t.common.nothingFound : t.sections.clients.empty.title}
          >
            <p>{q || letter ? t.clients.list.notFoundText : t.sections.clients.empty.text}</p>
          </StateCard>
        ) : (
          <>
            <p className="text-small text-mute" aria-live="polite">
              {t.clients.list.total(total)}
            </p>
            <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
              {items.map((c) => (
                <li
                  key={c.id}
                  className="relative flex min-h-row items-center gap-md border-b border-hairline px-lg py-md last:border-b-0 has-[a:hover]:bg-surface-pressed"
                >
                  <span
                    className="grid size-touch shrink-0 place-items-center rounded-full bg-brand-soft text-small-strong text-brand-soft-ink"
                    aria-hidden="true"
                  >
                    {initials(c)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                    <span className="flex min-w-0 items-center gap-sm">
                      {/* Ссылка растянута на всю строку (after), метка — над ней (z-10). */}
                      <Link
                        to="/clients/$personId"
                        params={{ personId: c.id }}
                        className="min-w-0 truncate text-body-strong after:absolute after:inset-0 after:content-['']"
                      >
                        {fullName(c)}
                      </Link>
                      <ClientMark mark={c.mark} size="sm" className="z-10" />
                    </span>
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

/** Фильтр по букве со счётчиками, «Сначала трудные» и легенда (цикл 10). */
function LetterFilter({
  counts,
  value,
  onChange,
  hardFirst,
  onHardFirst,
}: {
  counts: { A: number; B: number; V: number; N: number; stop: number };
  value: ClientLetterFilter | undefined;
  onChange: (v: ClientLetterFilter | undefined) => void;
  hardFirst: boolean;
  onHardFirst: (v: boolean) => void;
}) {
  const M = t.clientMark;
  const name = useId();
  const options: { key: ClientLetterFilter | "all"; label: string; count: number }[] = [
    { key: "all", label: M.filter.all, count: counts.A + counts.B + counts.V + counts.N },
    ...(["A", "B", "V", "N"] as const).map((l) => ({
      key: l,
      label: M.letter[l],
      count: counts[l],
    })),
    ...(counts.stop > 0
      ? [{ key: "stop" as const, label: M.filter.stop, count: counts.stop }]
      : []),
  ];
  const chip =
    "flex min-h-touch cursor-pointer items-center gap-xs rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand";
  return (
    <div className="flex flex-col gap-sm">
      <fieldset className="flex flex-wrap items-center gap-sm">
        <legend className="sr-only">{M.filter.legend}</legend>
        {options.map((o) => {
          const on = (value ?? "all") === o.key;
          return (
            <label
              key={o.key}
              className={cn(
                chip,
                on
                  ? "border-brand bg-brand-soft text-brand-soft-ink"
                  : "border-hairline bg-canvas text-ink hover:bg-surface-pressed",
              )}
            >
              <Radio
                name={name}
                className="sr-only"
                checked={on}
                onChange={() => onChange(o.key === "all" ? undefined : o.key)}
              />
              {o.key === "all" || o.key === "stop" ? o.label : <LetterDot letter={o.key} />}
              <span className="tabular text-mute">{o.count}</span>
            </label>
          );
        })}
        <label
          className={cn(
            chip,
            "border-hairline bg-canvas text-ink hover:bg-surface-pressed has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-soft-ink",
          )}
        >
          <Checkbox
            className="sr-only"
            checked={hardFirst}
            onChange={(e) => onHardFirst(e.target.checked)}
          />
          <ArrowDownWideNarrow className="size-icon-sm" aria-hidden="true" />
          {M.filter.sort}
        </label>
      </fieldset>
      <MarkLegend />
    </div>
  );
}
