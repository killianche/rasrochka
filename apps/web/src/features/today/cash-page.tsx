// «Касса за день» (03 п. 1.13, D-076): принято по способам и по сотрудникам,
// сторно отдельно. День — в адресе (?date=); переключатель одной строкой
// «‹ 5 ноября ›» (цикл 11): стрелки листают дни, касание даты — выбор дня
// (наше поле «Дата» с системным выбором), «›» выключена на сегодняшнем дне —
// будущей кассы нет. Владелец и наблюдатель видят всех (CASH.allStaffRoles),
// остальные — свою строку.
import { formatRub } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";
import { capitalize, formatDayMonth, formatTime, formatWeekdayDay, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { sectionById } from "@/access/sections";
import { cashQueryOptions } from "@/api/adapter";
import { StaffBars } from "@/components/charts/staff-bars";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import { DateInput } from "@/components/ui/field";
import { ChevronLeft, ChevronRight, Wallet } from "@/components/ui/icons";
import { HeroFact, MoneyHero } from "@/components/ui/money-hero";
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
    <Page title={K.short}>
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
              {/* А-9 цикла 12: сумма дня — один раз крупно, под ней — сколько платежей. */}
              {/* Редизайн 10.11.2026 (§5.1 «Касса»): итог дня — герой на материальной
                  карточке, способы и сотрудники — полосками в своих карточках. */}
              <section aria-label={K.total} className="flex flex-col gap-xl">
                <MoneyHero
                  label={K.total}
                  kop={BigInt(data.netKop)}
                  sub={K.countLine(K.payments(data.count))}
                  {...(data.reversedCount > 0
                    ? {
                        // Итог = принято − сторно: оба числа рядом, под разделителем.
                        footer: (
                          <dl className="grid grid-cols-2 gap-md">
                            <HeroFact
                              label={K.acceptedLabel}
                              amount={formatRub(BigInt(data.totalKop))}
                              date={null}
                            />
                            <HeroFact
                              label={K.reversedLabel}
                              amount={formatRub(BigInt(data.reversedKop))}
                              date={K.payments(data.reversedCount)}
                            />
                          </dl>
                        ),
                      }
                    : {})}
                />
                {data.byMethod.length > 0 ? (
                  <div className="card flex flex-col gap-md p-lg">
                    <h2 className="text-heading">{K.byMethod}</h2>
                    <StaffBars
                      label={t.visual.methodBars}
                      rows={data.byMethod.map((m) => ({
                        name:
                          t.payments.method[m.method as keyof typeof t.payments.method] ?? m.method,
                        amountKop: m.amountKop,
                        count: m.count,
                      }))}
                    />
                  </div>
                ) : null}
              </section>
              <div className="flex flex-col gap-xl">
                {data.byStaff.length > 0 ? (
                  <section className="flex flex-col gap-md card p-lg">
                    <h2 className="text-heading">{K.byStaff}</h2>
                    <StaffBars rows={data.byStaff} />
                  </section>
                ) : null}
                {/* Б-3 цикла 13: кто сделал сторно, кому и почему — на виду у владельца. */}
                {data.reversals.length > 0 ? (
                  <Details
                    summary={K.reversalsTitle(
                      data.reversedCount,
                      formatRub(BigInt(data.reversedKop)),
                    )}
                  >
                    <ul className="flex flex-col">
                      {data.reversals.map((r) => (
                        <li
                          key={r.paymentId}
                          className="flex flex-col gap-xxs border-b border-hairline py-md last:border-b-0"
                        >
                          {/* Номер — без табличных цифр (у Inter они раздвигают дефис), сумма и время — справа. */}
                          <span className="flex flex-wrap items-baseline justify-between gap-x-md">
                            <Link
                              to="/contracts/$contractId"
                              params={{ contractId: r.contractId }}
                              className="text-body-strong underline-offset-4 hover:underline"
                            >
                              {r.number}
                            </Link>
                            <span className="flex items-baseline gap-sm tabular">
                              <span className="text-body-strong">
                                {formatRub(BigInt(r.amountKop))}
                              </span>
                              <span className="text-small text-mute">
                                {formatTime(new Date(r.at))}
                              </span>
                            </span>
                          </span>
                          <span className="text-small text-mute">
                            {[
                              r.reasonCode
                                ? (t.payments.reverse.reasons[
                                    r.reasonCode as keyof typeof t.payments.reverse.reasons
                                  ] ?? r.reasonCode)
                                : null,
                              r.reason,
                            ]
                              .filter(Boolean)
                              .join(" — ")}
                          </span>
                          <span className="text-small text-mute">
                            {[
                              K.reversalBy(r.byName ?? t.today.staffNoName),
                              r.receivedByName && r.receivedByName !== r.byName
                                ? K.reversalReceived(r.receivedByName)
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Details>
                ) : null}
              </div>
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
