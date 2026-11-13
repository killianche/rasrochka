// Админка → «Обзор» (08 §3; цикл 11, угол Б): за 5 минут ответить «всё ли в
// порядке» — как Stripe Home. Сверху очередь решений (заявки магазинов, «Это
// не я» покупателей), ниже главные цифры по неделям плитками с мини-графиком и
// изменением к прошлой неделе, потом «Что сломалось» и магазины по статусам.
// Только счётчики и суммы — без имён и паспортов; «Не оформлять» магазинов
// сюда не попадает (тест API admin-overview). Мало данных — текст, а не график
// из нулей. Просьбы о помощи — нет канала поддержки (1.21), строки нет.
import { formatRub } from "@rasrochka/core";
import { ADMIN_OVERVIEW, ADMIN_TILE_ICON, webPath } from "@rasrochka/rules";
import { formatDateTime, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type AdminOverview, adminOverviewOptions } from "@/api/adapter";
import { StatTile } from "@/components/charts/stat-tile";
import { Page } from "@/components/page";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { ChevronRight, CircleCheck } from "@/components/ui/icons";
import { MaterialCard } from "@/components/ui/material-card";
import { cn } from "@/lib/utils";

const O = t.admin.overview;

export function AdminOverviewPage() {
  const overview = useQuery(adminOverviewOptions());
  const data = overview.data;
  return (
    <Page title={t.sections["admin-overview"].title}>
      {data === undefined ? (
        overview.isError ? (
          <ErrorState
            error={overview.error}
            onRetry={() => void overview.refetch()}
            retrying={overview.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        <div data-wide className="flex flex-col gap-xxl">
          <Decisions data={data} />
          <Numbers data={data} />
          <div className="grid grid-cols-1 gap-xl lg:grid-cols-2 lg:items-start">
            <Broken data={data} />
            <Statuses data={data} />
          </div>
        </div>
      )}
    </Page>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  // Редизайн 10.11.2026: пояснение к разделу — подсказкой и для диктора, а не строкой прозы.
  return (
    <section aria-label={title} className="flex flex-col gap-md">
      <div className="flex flex-col gap-xxs" {...(hint ? { title: hint } : {})}>
        <h2 className="px-xxs text-heading">{title}</h2>
        {hint ? <p className="sr-only">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Строка-ссылка списка: подпись, пояснение, стрелка. */
function RowLink({
  to,
  search,
  title,
  note,
  tone,
}: {
  to: string;
  search?: Record<string, string>;
  title: string;
  note?: string;
  tone?: "danger";
}) {
  return (
    <li className="border-b border-hairline last:border-b-0">
      <Link
        to={to}
        search={search}
        className="flex min-h-row items-center justify-between gap-md px-lg py-md hover:bg-surface-pressed"
      >
        <span className="flex min-w-0 flex-col gap-xxs">
          <span className={cn("text-body-strong", tone === "danger" && "text-danger-ink")}>
            {title}
          </span>
          {note ? <span className="text-small text-mute">{note}</span> : null}
        </span>
        <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
      </Link>
    </li>
  );
}

function Decisions({ data }: { data: AdminOverview }) {
  const disputes = useShowMore(data.disputes);
  // Запросы истории (E2.1, D-116): старые ответы без поля — пустой список.
  const alerts = data.historyAlerts ?? [];
  const nothing = data.orgs.pending === 0 && data.disputes.length === 0 && alerts.length === 0;
  return (
    <Section title={O.decisions}>
      {nothing ? (
        <p className="card flex items-center gap-sm p-lg text-body-strong text-tone-good-ink">
          <CircleCheck className="size-icon-md text-tone-good" aria-hidden="true" />
          {O.decisionsNone}
        </p>
      ) : null}
      {/* Редизайн 10.11.2026 (§5.2): заявки — герой с числом и одной кнопкой «Разобрать». */}
      {data.orgs.pending > 0 ? (
        <MaterialCard aria-label={O.pendingRow(data.orgs.pending)}>
          <div className="flex flex-wrap items-end justify-between gap-lg">
            <div className="flex min-w-0 flex-col gap-xs">
              <p className="text-label text-material-ink-2">{O.pendingHero}</p>
              <p className="text-display tabular">{data.orgs.pending}</p>
              {data.oldestPendingAt ? (
                <p className="text-small text-material-ink-2">
                  {O.oldestSince(formatDateTime(data.oldestPendingAt))}
                </p>
              ) : null}
            </div>
            <Link
              to={webPath("admin-orgs") as string}
              search={{ filter: "pending" } as never}
              aria-label={`${O.review}: ${O.pendingRow(data.orgs.pending)}`}
              className="press-round inline-flex min-h-button items-center gap-sm rounded-full bg-surface px-xl text-body-strong text-brand-pressed"
            >
              {O.review}
              <ChevronRight className="size-icon-md" aria-hidden="true" />
            </Link>
          </div>
        </MaterialCard>
      ) : null}
      {data.disputes.length > 0 ? (
        <ul className="flex flex-col overflow-hidden card">
          {data.disputes.length > 0 ? (
            <li className="flex flex-col gap-xs border-b border-hairline px-lg py-md last:border-b-0">
              <span className="text-body-strong text-danger-ink">
                {O.disputes(data.disputes.length)}
              </span>
              <span className="text-small text-mute">{O.disputesHint}</span>
              <ul id="admin-disputes" className="flex flex-col">
                {disputes.visible.map((d) => (
                  <li key={`${d.orgId}-${d.number}`}>
                    <Link
                      to={webPath("admin-org")}
                      params={{ orgId: d.orgId }}
                      className="flex min-h-touch flex-col justify-center gap-xxs py-xs text-small hover:text-brand"
                    >
                      <span className="tabular">
                        {O.disputeRow(d.store, d.number, formatDateTime(d.at))}
                      </span>
                      <span className="text-mute">
                        {t.contracts.disputeReason[
                          d.reason as keyof typeof t.contracts.disputeReason
                        ] ?? d.reason}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {disputes.hidden > 0 ? (
                <ShowMoreButton
                  open={disputes.open}
                  total={data.disputes.length}
                  controls="admin-disputes"
                  onToggle={disputes.toggle}
                />
              ) : null}
            </li>
          ) : null}
        </ul>
      ) : null}
      {alerts.length > 0 ? (
        <ul className="flex flex-col overflow-hidden card" aria-label={t.history.admin.title}>
          <li className="flex flex-col gap-xs px-lg py-md">
            <span className="text-body-strong text-danger-ink">{t.history.admin.title}</span>
            <ul className="flex flex-col">
              {alerts.map((a) => (
                <li key={a.orgId}>
                  <Link
                    to={webPath("admin-org")}
                    params={{ orgId: a.orgId }}
                    className="flex min-h-touch flex-col justify-center gap-xxs py-xs text-small hover:text-brand"
                  >
                    <span className="text-body-strong">{a.store}</span>
                    <span className="tabular text-mute">
                      {t.history.admin.row(a.requests, a.noContract)}
                      {a.limited ? ` · ${t.history.admin.limited}` : ""}
                      {a.passportDenied > 0
                        ? ` · ${t.history.admin.passportDenied(a.passportDenied)}`
                        : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        </ul>
      ) : null}
    </Section>
  );
}

type Week = AdminOverview["weeks"][number];

/** Доля вовремя за неделю; сроков не было — null («—»), а не 0. */
const onTimeShare = (w: Week | undefined) =>
  w && w.due > 0 ? Math.round((w.onTime / w.due) * 100) : null;

function Numbers({ data }: { data: AdminOverview }) {
  const weeks = data.weeks;
  const last = weeks.at(-1);
  const lastShare = onTimeShare(last);
  const prevShare = onTimeShare(weeks.at(-2));
  return (
    <Section title={O.numbers} hint={O.numbersHint(ADMIN_OVERVIEW.weeks)}>
      <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          title={O.newOrgs}
          icon={ADMIN_TILE_ICON.newOrgs}
          series={weeks.map((w) => w.newOrgs)}
          format={String}
          to={webPath("admin-orgs") as string}
          search={{ filter: "all" }}
          note={O.activeNow(data.orgs.active)}
        />
        <StatTile
          title={O.contracts}
          icon={ADMIN_TILE_ICON.contracts}
          series={weeks.map((w) => w.activeContracts)}
          format={String}
        />
        <StatTile
          title={O.received}
          icon={ADMIN_TILE_ICON.received}
          series={weeks.map((w) => w.receivedKop)}
          format={(v) => formatRub(BigInt(v))}
        />
        {/* Изменение доли к доле — в пунктах, а не «+9 %» от 80 %: пишем прошлую неделю как есть. */}
        <StatTile
          title={O.onTime}
          icon={ADMIN_TILE_ICON.onTime}
          series={weeks.map((w) => onTimeShare(w) ?? 0)}
          format={() => (lastShare === null ? O.shareNone : O.share(lastShare))}
          note={[
            O.onTimeNote(last?.due ?? 0),
            prevShare === null ? null : O.onTimePrev(O.share(prevShare)),
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      </div>
    </Section>
  );
}

function Broken({ data }: { data: AdminOverview }) {
  const b = data.broken;
  const rows: { key: string; title: string; search?: Record<string, string> }[] = [];
  if (b.adminStepFailed > 0) {
    rows.push({
      key: "step",
      title: `${O.adminStepFailed} · ${b.adminStepFailed}`,
      search: { action: "admin." },
    });
  }
  if (b.codesLocked > 0) rows.push({ key: "codes", title: `${O.codesLocked} · ${b.codesLocked}` });
  if (b.notificationsFailed > 0) {
    rows.push({ key: "notify", title: `${O.notificationsFailed} · ${b.notificationsFailed}` });
  }
  return (
    <Section title={O.broken(ADMIN_OVERVIEW.brokenDays)}>
      {rows.length === 0 ? (
        <div className="flex flex-col gap-xxs card p-lg">
          <p className="flex items-center gap-sm text-body-strong text-tone-good-ink">
            <CircleCheck className="size-icon-md text-tone-good" aria-hidden="true" />
            {O.brokenNone}
          </p>
          {b.notificationsSent === 0 ? (
            <p className="text-small text-mute">{O.notificationsNone}</p>
          ) : null}
        </div>
      ) : (
        <ul className="flex flex-col overflow-hidden card">
          {rows.map((r) => (
            <RowLink
              key={r.key}
              to={webPath("admin-audit") as string}
              title={r.title}
              tone="danger"
              {...(r.search ? { search: r.search } : {})}
            />
          ))}
          {b.notificationsSent === 0 ? (
            <li className="px-lg py-md text-small text-mute">{O.notificationsNone}</li>
          ) : null}
        </ul>
      )}
    </Section>
  );
}

function Statuses({ data }: { data: AdminOverview }) {
  return (
    <Section title={O.statuses}>
      <ul className="flex flex-col overflow-hidden card">
        <RowLink
          to={webPath("admin-orgs") as string}
          search={{ filter: "active" }}
          title={`${O.active} · ${data.orgs.active}`}
        />
        <RowLink
          to={webPath("admin-orgs") as string}
          search={{ filter: "blocked" }}
          title={`${O.blocked} · ${data.orgs.blocked}`}
        />
        <RowLink
          to={webPath("admin-orgs") as string}
          search={{ filter: "rejected" }}
          title={`${O.rejected} · ${data.orgs.rejected}`}
        />
      </ul>
    </Section>
  );
}
