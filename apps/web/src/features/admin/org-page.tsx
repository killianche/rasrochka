// Админка → карточка магазина (05 «Раз база общая», 12 §5): данные заявки и
// владелец (звонок — главная проверка), решения и их история. Решают
// superadmin и moderator; поддержка и финансы только смотрят (D-071).
// Отказ и блокировка — с причиной: её увидит владелец магазина.
import { ACTION_ICON, REVIEW, webPath } from "@rasrochka/rules";
import { formatDate, formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { useCanAdmin } from "@/access/can";
import {
  type AdminOrg,
  type AdminReviewAction,
  adminOrgOptions,
  reviewOrg,
  setOrgShowcase,
} from "@/api/adapter";
import { RowMenu } from "@/components/row-menu";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { ArrowLeft, ICON_BY_NAME } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { actionLabel } from "./words";

const ORG_STATUS_LABEL = t.domain.orgStatus;
const prettyPhone = formatPhoneE164;

interface ActionSpec {
  action: AdminReviewAction;
  label: string;
  variant: "primary" | "soft" | "danger";
  /** Нужна причина — откроется окно с полем. */
  reason?: { title: string; hint: string };
}

function actionsFor(org: AdminOrg): ActionSpec[] {
  switch (org.status) {
    case "pending":
      return [
        { action: "approve", label: t.admin.org.action.approve, variant: "primary" },
        {
          action: "reject",
          label: t.admin.org.action.reject,
          variant: "soft",
          reason: t.admin.org.reject,
        },
      ];
    case "active":
    case "suspended":
      return [
        {
          action: "block",
          label: t.admin.org.action.block,
          variant: "danger",
          reason: t.admin.org.block,
        },
      ];
    case "blocked":
    case "rejected":
      return [{ action: "restore", label: t.admin.org.action.restore, variant: "primary" }];
  }
}

export function AdminOrgPage({ id }: { id: string }) {
  const org = useQuery(adminOrgOptions(id));
  if (org.data === undefined) {
    return org.isError ? (
      <ErrorState error={org.error} onRetry={() => void org.refetch()} retrying={org.isFetching} />
    ) : (
      <PageSkeleton />
    );
  }
  return <OrgCard org={org.data} />;
}

function OrgCard({ org }: { org: AdminOrg }) {
  const queryClient = useQueryClient();
  const canDecide = useCanAdmin("orgs.review");
  const [asking, setAsking] = useState<ActionSpec | null>(null);
  const decide = useMutation({
    mutationFn: ({ action, reason }: { action: AdminReviewAction; reason?: string }) =>
      reviewOrg(org.id, action, reason),
    onSuccess: async (next) => {
      setAsking(null);
      queryClient.setQueryData(adminOrgOptions(org.id).queryKey, next);
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });
  const error = failureText(decide.error, 0);
  const facts: Array<[string, React.ReactNode]> = [
    [
      t.admin.org.facts.kind,
      t.domain.orgKind[org.kind === "store" ? "store" : "installment_company"],
    ],
    [t.common.fields.inn, org.inn ?? t.admin.org.notSpecified],
    [t.common.fields.address, org.address ?? t.admin.org.notSpecified],
    [t.common.fields.storePhone, org.phone ? prettyPhone(org.phone) : t.admin.org.notSpecified],
    [
      t.admin.org.facts.owner,
      org.owner ? (
        <>
          {org.owner.displayName ?? t.admin.org.noName} ·{" "}
          <a
            className="text-brand underline-offset-4 hover:underline"
            href={`tel:${org.owner.phone}`}
          >
            {prettyPhone(org.owner.phone)}
          </a>
        </>
      ) : (
        t.admin.org.noOwner
      ),
    ],
    [t.admin.org.facts.submitted, formatDate(org.createdAt)],
    [
      t.admin.org.facts.counts,
      `${org.counts.staff} · ${org.counts.products} · ${org.counts.tariffs}`,
    ],
  ];

  const hasDecision =
    !canDecide ||
    actionsFor(org).some((spec) => spec.variant !== "danger") ||
    org.innMatches.length > 0 ||
    (error !== null && asking === null);
  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <Link
          to={webPath("admin-orgs") as string}
          className="flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          {t.sections["admin-orgs"].title}
        </Link>
        <div className="flex flex-wrap items-center gap-sm">
          <h1 className="text-title">{org.name}</h1>
          {/* Статус — всегда пилюлей, и «Работает» тоже (цикл 12, А-7). */}
          <StatusPill kind="org" status={org.status} />
          {/* Необратимое для другого человека — в «⋯», не первой кнопкой (цикл 12, А-7). */}
          {canDecide ? (
            <span className="ml-auto">
              <RowMenu
                who={org.name}
                actions={actionsFor(org)
                  .filter((spec) => spec.variant === "danger")
                  .map((spec) => ({
                    key: spec.action,
                    label: spec.label,
                    icon: ICON_BY_NAME[spec.action === "block" ? ACTION_ICON.block : "circle-x"],
                    disabled: decide.isPending,
                    onSelect: () =>
                      spec.reason ? setAsking(spec) : decide.mutate({ action: spec.action }),
                  }))}
              />
            </span>
          ) : null}
        </div>
        {/* Статус уже знаком у названия (цикл 11, Б-5); строкой — только причина решения. */}
        {org.reviewNote ? (
          <p className="text-body text-mute">{t.admin.org.reason(org.reviewNote)}</p>
        ) : null}
      </div>

      {/* У работающего магазина главных кнопок нет (блокировка — в «⋯»): пустую плашку не рисуем. */}
      {hasDecision ? (
        <section className="flex flex-col gap-md card p-xl" aria-label={t.admin.org.decision}>
          {canDecide ? (
            <div className="flex flex-wrap gap-sm empty:hidden">
              {actionsFor(org)
                .filter((spec) => spec.variant !== "danger")
                .map((spec) => (
                  <Button
                    key={spec.action}
                    variant={spec.variant}
                    disabled={decide.isPending}
                    onClick={() =>
                      spec.reason ? setAsking(spec) : decide.mutate({ action: spec.action })
                    }
                  >
                    {decide.isPending && decide.variables?.action === spec.action ? (
                      <Spinner />
                    ) : null}
                    {spec.label}
                  </Button>
                ))}
            </div>
          ) : (
            <p className="text-small text-mute">{t.admin.org.reviewersOnly}</p>
          )}
          {org.status === "pending" && canDecide ? (
            <p className="text-small text-mute">{t.admin.org.callFirst}</p>
          ) : null}
          {org.innMatches.length > 0 ? (
            <div
              role="status"
              className="rounded-md bg-warning-soft px-lg py-md text-small text-warning-ink"
            >
              <span className="text-small-strong">{t.admin.org.innMatches}</span>{" "}
              {org.innMatches.map((m, index) => (
                <span key={m.id}>
                  {index > 0 ? ", " : ""}
                  <Link
                    to={webPath("admin-org")}
                    params={{ orgId: m.id }}
                    className="underline underline-offset-4"
                  >
                    {m.name}
                  </Link>{" "}
                  ({ORG_STATUS_LABEL[m.status].toLowerCase()})
                </span>
              ))}
              {t.admin.org.innMatchesTail}
            </div>
          ) : null}
          {error && asking === null ? <FormAlert>{error}</FormAlert> : null}
        </section>
      ) : null}

      <dl className="flex flex-col card px-xl py-md">
        {facts.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-xxs border-t border-hairline py-sm first:border-t-0 sm:flex-row sm:justify-between sm:gap-lg"
          >
            <dt className="text-small text-mute">{label}</dt>
            <dd className="text-body tabular sm:text-right">{value}</dd>
          </div>
        ))}
      </dl>

      {org.kind === "store" ? <ShowcaseFlag org={org} /> : null}

      <section className="flex flex-col gap-sm card p-xl" aria-label={t.admin.org.staffTitle}>
        <h2 className="text-heading">{t.admin.org.staffTitle}</h2>
        <p className="text-small text-mute">{t.admin.org.staffLead}</p>
        <ul className="flex flex-col">
          {org.staff.map((m) => (
            <li
              key={m.phone}
              className="flex flex-col gap-xxs border-b border-hairline py-sm last:border-b-0"
            >
              <span className="text-body-strong">
                {`${m.name ?? t.staff.noName} · ${t.domain.role[m.role as keyof typeof t.domain.role] ?? m.role}`}
              </span>
              <span className="text-small text-mute tabular">
                {[
                  prettyPhone(m.phone),
                  t.staff.status[m.status as keyof typeof t.staff.status] ?? m.status,
                  m.lastLoginAt
                    ? t.admin.org.lastLogin(formatDateTime(m.lastLoginAt))
                    : t.admin.org.neverLoggedIn,
                ].join(" · ")}
              </span>
            </li>
          ))}
          {org.invites.map((i) => (
            <li
              key={`invite-${i.phone}`}
              className="flex flex-col gap-xxs border-b border-hairline py-sm last:border-b-0"
            >
              <span className="text-body-strong">
                {`${prettyPhone(i.phone)} · ${t.domain.role[i.role as keyof typeof t.domain.role] ?? i.role}`}
              </span>
              <span className="text-small text-warning-ink">
                {t.admin.org.invited(formatDateTime(i.at))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <div className="flex flex-wrap items-baseline justify-between gap-md">
          <h2 className="text-heading">{t.admin.org.history}</h2>
          <Link
            to={webPath("admin-audit") as string}
            search={{ orgId: org.id }}
            className="flex min-h-touch items-center text-small text-brand underline-offset-4 hover:underline"
          >
            {t.admin.org.fullJournal}
          </Link>
        </div>
        <ol className="flex flex-col card px-xl py-md">
          {org.history.map((h) => (
            <li
              key={`${h.at}-${h.action}`}
              className="flex flex-col gap-xxs border-t border-hairline py-sm first:border-t-0"
            >
              <span className="text-body">
                {actionLabel(h.action)}
                {h.from && h.to
                  ? ` · ${ORG_STATUS_LABEL[h.from as keyof typeof ORG_STATUS_LABEL] ?? h.from} → ${ORG_STATUS_LABEL[h.to as keyof typeof ORG_STATUS_LABEL] ?? h.to}`
                  : ""}
              </span>
              <span className="text-small text-mute tabular">
                {formatDateTime(h.at)}
                {h.actorPhone ? ` · ${h.actorName ?? prettyPhone(h.actorPhone)}` : ""}
              </span>
              {h.reason ? (
                <span className="text-small">{t.common.reasonQuoted(h.reason)}</span>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      {asking ? (
        <ReasonDialog
          spec={asking}
          pending={decide.isPending}
          error={error}
          onCancel={() => {
            setAsking(null);
            decide.reset();
          }}
          onSubmit={(reason) => decide.mutate({ action: asking.action, reason })}
        />
      ) : null}
    </div>
  );
}

const REASON_MAX = REVIEW.reasonMax;

/** Причина отказа или блокировки — системное модальное окно; Esc закрывает. */
export function ReasonDialog({
  spec,
  pending,
  error,
  onCancel,
  onSubmit,
}: {
  spec: Pick<ActionSpec, "label" | "variant" | "reason">;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const fieldId = useId();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
    };
  }, []);
  const empty = reason.trim() === "";
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(100%-2*var(--space-lg),32rem)] rounded-lg bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <form
        className="flex flex-col gap-lg p-xl"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!empty) onSubmit(reason.trim());
        }}
        noValidate
      >
        <h2 id={titleId} className="text-heading">
          {spec.reason?.title ?? spec.label}
        </h2>
        <div className="flex flex-col gap-xs">
          <Label htmlFor={fieldId}>{t.admin.org.reasonLabel}</Label>
          <Textarea
            id={fieldId}
            maxLength={REASON_MAX}
            value={reason}
            autoFocus
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={tried && empty ? true : undefined}
            aria-describedby={`${fieldId}-hint`}
          />
          <p id={`${fieldId}-hint`} className="text-small text-mute">
            {spec.reason?.hint}. {t.common.ofTotal(reason.length, REASON_MAX)}.
          </p>
          {tried && empty ? <FormAlert>{t.admin.org.reasonRequired}</FormAlert> : null}
          {error ? <FormAlert>{error}</FormAlert> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-sm">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.common.cancel}
          </Button>
          <Button type="submit" variant={spec.variant} disabled={pending}>
            {pending ? <Spinner /> : null}
            {spec.label}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Флаг витрины магазина (E3.11, D-130): товары на витрине покупателей или нет. */
function ShowcaseFlag({ org }: { org: AdminOrg }) {
  const queryClient = useQueryClient();
  const canSwitch = useCanAdmin("showcase.moderate");
  const F = t.admin.org.showcase;
  const toggle = useMutation({
    mutationFn: () => setOrgShowcase(org.id, !org.showcase.listed),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminOrgOptions(org.id).queryKey }),
  });
  return (
    <section className="flex flex-col gap-sm card p-xl" aria-label={F.title}>
      <h2 className="text-heading">{F.title}</h2>
      <p className="text-small text-mute">
        {[org.showcase.listed ? F.on : F.off, org.showcase.trusted ? F.trusted : F.notTrusted].join(
          " · ",
        )}
      </p>
      {toggle.isError ? <FormAlert>{failureText(toggle.error, 0)}</FormAlert> : null}
      {canSwitch ? (
        <div>
          <Button
            type="button"
            variant={org.showcase.listed ? "danger" : "primary"}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate()}
          >
            {toggle.isPending ? <Spinner /> : null}
            {org.showcase.listed ? F.turnOff : F.turnOn}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
