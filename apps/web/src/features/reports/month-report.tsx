// Месяц в «Сейфе» (этап 8, D-144, FINANCE.md §4.4, макет ux2/smes/6-report): пять
// ответов сверху вниз — собрали по графику (с людьми), пришло, просрочено по срокам
// (с именами), ждём до конца месяца (из них — у тех, кто в просрочке), должны
// магазину (выдано, в рассрочку по новым, закрыто). Цифры — GET /org/reports.
import { formatRub } from "@rasrochka/core";
import { COLLECTIONS, webPath } from "@rasrochka/rules";
import { formatDayMonth, formatDayMonthShort, formatMonthIn, t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";
import type { Reports } from "@/api/adapter";
import { HeroAmount } from "@/components/ui/money-hero";
import { cn } from "@/lib/utils";

const S = t.reports.seyf;
const rub = (kop: number) => formatRub(BigInt(kop));
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part * 100) / whole) : 0);
const addDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

export function MonthReport({ data }: { data: Reports }) {
  const month = data.date.slice(0, 7);
  const first = `${month}-01`;
  return (
    <div className="flex flex-col gap-xl">
      <Collected data={data} first={first} />
      <Came data={data} first={first} month={month} />
      <Late data={data} />
      <Wait data={data} />
      <Owed data={data} month={month} />
    </div>
  );
}

function Block({
  id,
  title,
  aside,
  children,
  tone,
  step,
}: {
  id: string;
  title: string;
  aside?: string;
  children: ReactNode;
  tone?: "danger";
  step: number;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xxs px-xxs">
        <h2 id={id} className="text-heading text-ink">
          {title}
        </h2>
        {aside ? <span className="text-small text-mute">{aside}</span> : null}
      </div>
      <div
        {...(tone ? { "data-tone": tone } : {})}
        className={cn("rise flex flex-col gap-md p-lg", tone ? "tone-panel" : "card")}
        style={{ "--rise-step": step } as CSSProperties}
      >
        {children}
      </div>
    </section>
  );
}

// ——— Собрали по графику ———

function Collected({ data, first }: { data: Reports; first: string }) {
  const mtd = data.monthToDate;
  const yesterday = addDays(data.date, -1);
  const pct = share(mtd.paidKop, mtd.scheduledKop);
  // Сначала кто не оплатил, потом частично, потом оплатившие; внутри — по сроку.
  const rank = (p: (typeof mtd.people)[number]) =>
    p.paidKop >= p.dueKop ? 2 : p.paidKop > 0 ? 1 : 0;
  const people = [...mtd.people].sort(
    (a, b) => rank(a) - rank(b) || a.firstDue.localeCompare(b.firstDue),
  );
  const shown = people.slice(0, COLLECTIONS.reportPeopleShown);
  const prev = data.months.at(-2);
  return (
    <section aria-labelledby="r-collected" className="rise card flex flex-col gap-md p-lg">
      <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xxs">
        <h2 id="r-collected" className="text-body-strong text-mute">
          {S.collected}
        </h2>
        {mtd.scheduledKop > 0 ? (
          <span className="text-small text-mute">
            {S.collectedRange(
              formatDayMonthShort(first).split(/\s/)[0] ?? "1",
              formatDayMonthShort(yesterday),
            )}
          </span>
        ) : null}
      </div>
      {mtd.scheduledKop > 0 ? (
        <>
          <div data-money className="flex flex-col gap-xxs">
            <HeroAmount kop={BigInt(mtd.paidKop)} className="text-ink" />
            <span className="text-body text-ink tabular">
              {S.collectedOf(rub(mtd.scheduledKop), pct)}
            </span>
          </div>
          <div
            role="img"
            aria-label={S.collectedOf(rub(mtd.scheduledKop), pct)}
            className="h-progress-bar overflow-hidden rounded-full bg-hairline"
          >
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.min(pct, 100)}%` }}
            />
          </div>
          <ul className="flex flex-col divide-y divide-hairline">
            {shown.map((p) => {
              const done = p.paidKop >= p.dueKop;
              const part = !done && p.paidKop > 0;
              return (
                <li key={p.personId} data-money className="flex items-baseline gap-sm py-xs">
                  <Link
                    to={webPath("client")}
                    params={{ personId: p.personId }}
                    className="min-w-0 flex-1 truncate rounded-sm text-body text-ink outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {p.firstName}
                    <span className="text-small text-mute">
                      {" "}
                      · {formatDayMonthShort(p.firstDue)}
                    </span>
                  </Link>
                  <span
                    className={cn(
                      "shrink-0 text-small",
                      done ? "text-good-ink" : part ? "text-warning-ink" : "text-danger-ink",
                    )}
                  >
                    {done ? S.paid : part ? S.partly(rub(p.paidKop)) : S.unpaid}
                  </span>
                  <span className="shrink-0 text-right text-body-strong text-ink tabular">
                    {rub(p.dueKop)}
                  </span>
                </li>
              );
            })}
          </ul>
          {people.length > shown.length ? (
            <p className="-mt-xs text-small text-mute">
              {S.morePeople(people.length - shown.length)}
            </p>
          ) : null}
        </>
      ) : (
        <p className="text-body text-mute">{S.noPlan}</p>
      )}
      <p className="text-small text-mute">
        {S.todayLater}
        {prev && prev.scheduledKop > 0
          ? ` ${S.lastMonth(
              formatMonthIn(prev.month),
              rub(prev.scheduledPaidKop),
              rub(prev.scheduledKop),
              share(prev.scheduledPaidKop, prev.scheduledKop),
            )}`
          : ""}
      </p>
    </section>
  );
}

// ——— Пришло ———

function Came({ data, first, month }: { data: Reports; first: string; month: string }) {
  const mtd = data.monthToDate;
  return (
    <Block
      id="r-came"
      step={1}
      title={S.came(formatMonthIn(month))}
      aside={S.cameRange(
        formatDayMonthShort(first).split(/\s/)[0] ?? "1",
        formatDayMonthShort(data.date),
      )}
    >
      <div data-money className="flex flex-col gap-xs">
        <HeroAmount
          kop={BigInt(mtd.paymentsKop + mtd.downPaymentsKop)}
          size="stat"
          className="text-ink"
        />
        <p className="text-small text-mute">
          {S.cameSplit(rub(mtd.paymentsKop), rub(mtd.downPaymentsKop))}
        </p>
      </div>
    </Block>
  );
}

// ——— Просрочено по срокам ———

function Late({ data }: { data: Reports }) {
  const people = data.overduePeople;
  const total = people.reduce((s, p) => s + p.overdueKop, 0);
  const [b1, b2] = COLLECTIONS.reportOverdueBuckets as readonly [number, number];
  const groups = [
    people.filter((p) => p.overdueDays <= b1),
    people.filter((p) => p.overdueDays > b1 && p.overdueDays <= b2),
    people.filter((p) => p.overdueDays > b2),
  ];
  const sums = groups.map((g) => g.reduce((s, p) => s + p.overdueKop, 0));
  const ink = ["text-warning-ink", "text-danger-ink", "text-danger-ink"] as const;
  const bar = ["bg-warning-ink", "bg-danger/80", "bg-danger"] as const;
  return (
    <Block
      id="r-late"
      step={2}
      title={S.late}
      aside={S.lateWhen(formatDayMonthShort(data.date), people.length)}
      {...(total > 0 ? { tone: "danger" as const } : {})}
    >
      {total === 0 ? (
        <p className="text-body text-good-ink">{S.lateNone}</p>
      ) : (
        <>
          <HeroAmount kop={BigInt(total)} size="stat" className="text-danger-ink" />
          <div className="flex h-progress-bar gap-xxs" aria-hidden="true">
            {sums.map((kop, i) =>
              kop > 0 ? (
                <span
                  key={S.buckets[i]}
                  className={cn("h-full rounded-full", bar[i])}
                  style={{ flexGrow: kop }}
                />
              ) : null,
            )}
          </div>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(var(--size-tile-min),1fr))] gap-sm">
            {groups.map((g, i) => (
              <div
                key={S.buckets[i]}
                data-money
                className="tone-tile flex min-w-0 flex-col gap-xxs p-md"
              >
                <dt className={cn("text-small-strong", ink[i])}>{S.buckets[i]}</dt>
                <dd className="flex flex-col gap-xxs">
                  <span className="text-body-strong text-ink tabular">{rub(sums[i] ?? 0)}</span>
                  {g.length > 0 ? (
                    <span className="text-caption text-mute">
                      {S.bucketPeople(g.map((p) => p.firstName))}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Block>
  );
}

// ——— Ждём до конца месяца ———

function Wait({ data }: { data: Reports }) {
  const w = data.restOfMonth;
  return (
    <Block
      id="r-wait"
      step={3}
      title={S.wait(formatDayMonth(w.until))}
      aside={S.waitRange(
        formatDayMonthShort(data.date).split(/\s/)[0] ?? "",
        formatDayMonthShort(w.until),
      )}
    >
      <div data-money className="flex flex-col gap-xs">
        <HeroAmount kop={BigInt(w.waitKop)} size="stat" className="text-ink" />
        <p className="text-small text-mute">
          {S.waitText}
          {w.fromLateKop > 0 ? S.waitLate(rub(w.fromLateKop), w.fromLatePeople) : ""}
        </p>
      </div>
    </Block>
  );
}

// ——— Должны магазину ———

function Owed({ data, month }: { data: Reports; month: string }) {
  const p = data.portfolio;
  const cur = data.months.at(-1);
  const m = formatMonthIn(month);
  return (
    <Block id="r-owed" step={4} title={S.owed} aside={S.owedWho}>
      <div data-money className="flex flex-col gap-xs">
        <HeroAmount kop={BigInt(p.remainingKop)} size="stat" className="text-ink" />
        <p className="text-small text-mute">{S.owedText(p.activeContracts, p.clients)}</p>
      </div>
      <dl className="flex flex-col divide-y divide-hairline border-t border-hairline">
        <Row label={S.issued(m)} value={S.issuedValue(cur?.newContracts ?? 0)} />
        <Row
          label={S.financed}
          note={S.financedNote}
          value={rub(data.monthToDate.newFinancedKop)}
        />
        <Row label={S.closed(m)} value={S.closedValue(data.monthToDate.closedContracts)} />
      </dl>
    </Block>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div data-money className="flex items-baseline justify-between gap-md py-sm">
      <dt className="text-body text-ink">
        {label}
        {note ? <span className="text-small text-mute"> · {note}</span> : null}
      </dt>
      <dd className="shrink-0 text-body-strong text-ink tabular">{value}</dd>
    </div>
  );
}
