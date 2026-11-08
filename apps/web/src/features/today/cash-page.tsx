// «Касса за день» (03 п. 1.13, D-076): принято по способам и по сотрудникам,
// сторно отдельно. День — в адресе (?date=); переключатель одной строкой
// «‹ 5 ноября ›» (цикл 11): стрелки листают дни, касание даты — выбор дня
// (наше поле «Дата» с системным выбором), «›» выключена на сегодняшнем дне —
// будущей кассы нет. Владелец и наблюдатель видят всех (CASH.allStaffRoles),
// остальные — свою строку.
import { formatRub } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";
import { capitalize, formatDayMonth, formatWeekdayDay, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { sectionById } from "@/access/sections";
import { cashQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { OfflineBanner } from "@/components/states/offline-banner";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/field";
import { ChevronLeft, ChevronRight, Wallet } from "@/components/ui/icons";
import { CashExportButton } from "./cash-export";

const K = t.cash;
const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** ?date=YYYY-MM-DD; иначе — сегодня по данным сервера. */
export function validateCashSearch(raw: Record<string, unknown>): { date?: string } {
  return typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ? { date: raw.date }
    : {};
}

export function CashPage() {
  const search = useSearch({ strict: false }) as { date?: string };
  const navigate = useNavigate();
  const cash = useQuery(cashQueryOptions(search.date ?? null));
  const data = cash.data;
  const go = (date: string) =>
    void navigate({ to: sectionById("cash").path as string, search: { date } as never });

  return (
    <Page title={data ? K.heading(formatDayMonth(data.date)) : K.title}>
      {data === undefined ? (
        cash.isError ? (
          <ErrorState
            error={cash.error}
            onRetry={() => void cash.refetch()}
            retrying={cash.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        <div data-wide className="flex flex-col gap-xl">
          {cash.isError ? <OfflineBanner dataUpdatedAt={cash.dataUpdatedAt} /> : null}
          {/* Выгрузка — за месяц, а не за день: стоит рядом с выбором дня, справа на ПК. */}
          <div className="flex flex-wrap items-center justify-between gap-md">
            <DaySwitcher date={data.date} onChange={go} />
            <CashExportButton />
          </div>
          {data.onlyOwn ? <p className="text-small text-mute">{K.onlyOwn}</p> : null}
          {data.count === 0 && data.reversedCount === 0 ? (
            <StateCard icon={Wallet} art="calendar" title={K.emptyTitle}>
              <p>{K.emptyText}</p>
            </StateCard>
          ) : (
            <div className="grid grid-cols-1 gap-xl lg:grid-cols-2 lg:items-start">
              <section className="flex flex-col gap-sm rounded-lg bg-surface p-xl">
                <h2 className="text-heading">{K.total}</h2>
                <p className="text-display tabular">{formatRub(BigInt(data.netKop))}</p>
                <p className="text-body text-mute tabular">
                  {[
                    K.accepted(K.payments(data.count), formatRub(BigInt(data.totalKop))),
                    data.reversedCount > 0
                      ? K.reversed(data.reversedCount, formatRub(BigInt(data.reversedKop)))
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <h3 className="mt-md text-body-strong">{K.byMethod}</h3>
                <ul className="flex flex-col gap-xs">
                  {data.byMethod.map((m) => (
                    <li key={m.method} className="flex justify-between gap-md text-body tabular">
                      <span>
                        {t.payments.method[m.method as keyof typeof t.payments.method] ?? m.method}
                      </span>
                      <span>{formatRub(BigInt(m.amountKop))}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="flex flex-col gap-sm rounded-lg bg-surface p-xl">
                <h2 className="text-heading">{K.byStaff}</h2>
                <ul className="flex flex-col">
                  {data.byStaff.map((s) => (
                    <li
                      key={s.userId}
                      className="flex flex-wrap justify-between gap-md border-b border-hairline py-md last:border-b-0"
                    >
                      <span className="flex flex-col">
                        <span className="text-body">{s.name ?? "—"}</span>
                        {s.role ? (
                          <span className="text-small text-mute">
                            {t.domain.role[s.role as keyof typeof t.domain.role] ?? s.role}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-body tabular">
                        {formatRub(BigInt(s.amountKop))} · {s.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}

/** «‹ четверг, 5 ноября ›»: стрелки — соседние дни, дата — выбор дня; вперёд сегодняшнего нельзя. */
function DaySwitcher({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const today = businessToday();
  return (
    <div className="flex w-full min-w-0 items-center gap-sm sm:w-auto sm:max-w-(--spacing-phone-page)">
      <Button
        variant="soft"
        size="icon"
        className="size-field rounded-field"
        aria-label={K.prevDay}
        onClick={() => onChange(shiftDay(date, -1))}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <DateInput
        value={date}
        max={today}
        onValueChange={(v) => {
          // Будущего дня в кассе нет: выбор позже сегодня — сегодня.
          if (v !== "" && v <= today) onChange(v);
          else if (v !== "") onChange(today);
        }}
        format={(v) => capitalize(formatWeekdayDay(v))}
        aria-label={K.pickDay(formatDayMonth(date))}
        // min-w-0: при тексте 200 % длинная дата сокращается, а не раздвигает экран (Б-1).
        className="min-w-0 flex-1"
      />
      <Button
        variant="soft"
        size="icon"
        className="size-field rounded-field"
        aria-label={K.nextDay}
        disabled={date >= today}
        onClick={() => onChange(shiftDay(date, 1))}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
