// Админка → карточка магазина (05 «Раз база общая», 12 §5): данные заявки и
// владелец (звонок — главная проверка), решения и их история. Решают
// superadmin и moderator; поддержка и финансы только смотрят (D-071).
// Отказ и блокировка — с причиной: её увидит владелец магазина.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type AdminOrg, type AdminReviewAction, adminOrgOptions, reviewOrg } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "@/features/shell/me-context";
import { OrgStatusBadge } from "@/features/shell/org-status-badge";
import {
  AUDIT_PATH,
  actionLabel,
  formatDate,
  formatDateTime,
  ORG_STATUS_LABEL,
  ORGS_PATH,
  prettyPhone,
} from "./words";

const REVIEWERS = new Set(["superadmin", "moderator"]);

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
        { action: "approve", label: "Подтвердить", variant: "primary" },
        {
          action: "reject",
          label: "Отклонить",
          variant: "soft",
          reason: {
            title: "Отклонить заявку",
            hint: "Например: «ИНН не совпадает с названием» или «не дозвонились до владельца»",
          },
        },
      ];
    case "active":
    case "suspended":
      return [
        {
          action: "block",
          label: "Заблокировать",
          variant: "danger",
          reason: {
            title: "Заблокировать магазин",
            hint: "Сотрудники сразу потеряют доступ к кабинету; клиенты сохранят доступ к своим договорам",
          },
        },
      ];
    case "blocked":
    case "rejected":
      return [{ action: "restore", label: "Вернуть", variant: "primary" }];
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
  const me = useMe();
  const queryClient = useQueryClient();
  const canDecide = me.platformRole !== null && REVIEWERS.has(me.platformRole);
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
    ["Тип", org.kind === "store" ? "Магазин" : "Рассрочечная компания"],
    ["ИНН", org.inn ?? "не указан"],
    ["Адрес", org.address ?? "не указан"],
    ["Телефон магазина", org.phone ? prettyPhone(org.phone) : "не указан"],
    [
      "Владелец",
      org.owner ? (
        <>
          {org.owner.displayName ?? "Без имени"} ·{" "}
          <a
            className="text-brand underline-offset-4 hover:underline"
            href={`tel:${org.owner.phone}`}
          >
            {prettyPhone(org.owner.phone)}
          </a>
        </>
      ) : (
        "нет"
      ),
    ],
    ["Заявка подана", formatDate(org.createdAt)],
    [
      "Сотрудников · товаров · условий",
      `${org.counts.staff} · ${org.counts.products} · ${org.counts.tariffs}`,
    ],
  ];

  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <Link
          to={ORGS_PATH}
          className="flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          Магазины
        </Link>
        <div className="flex flex-wrap items-center gap-sm">
          <h1 className="text-title">{org.name}</h1>
          <OrgStatusBadge status={org.status} />
        </div>
        <p className="text-body text-mute">
          {ORG_STATUS_LABEL[org.status]}
          {org.reviewNote ? ` · причина: «${org.reviewNote}»` : ""}
        </p>
      </div>

      <section className="flex flex-col gap-md rounded-lg bg-surface p-xl" aria-label="Решение">
        {canDecide ? (
          <div className="flex flex-wrap gap-sm">
            {actionsFor(org).map((spec) => (
              <Button
                key={spec.action}
                variant={spec.variant}
                disabled={decide.isPending}
                onClick={() =>
                  spec.reason ? setAsking(spec) : decide.mutate({ action: spec.action })
                }
              >
                {decide.isPending && decide.variables?.action === spec.action ? <Spinner /> : null}
                {spec.label}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-small text-mute">
            Решения по магазинам принимают администратор и модератор платформы.
          </p>
        )}
        {org.status === "pending" && canDecide ? (
          <p className="text-small text-mute">
            Перед решением позвоните владельцу и сверьте ИНН и адрес.
          </p>
        ) : null}
        {org.innMatches.length > 0 ? (
          <div
            role="status"
            className="rounded-md bg-warning-soft px-lg py-md text-small text-warning-ink"
          >
            <span className="text-small-strong">Тот же ИНН у другого магазина:</span>{" "}
            {org.innMatches.map((m, index) => (
              <span key={m.id}>
                {index > 0 ? ", " : ""}
                <Link
                  to="/admin/orgs/$orgId"
                  params={{ orgId: m.id }}
                  className="underline underline-offset-4"
                >
                  {m.name}
                </Link>{" "}
                ({ORG_STATUS_LABEL[m.status].toLowerCase()})
              </span>
            ))}
            . Возможно, это повторная заявка после блокировки или отказа.
          </div>
        ) : null}
        {error && asking === null ? <FormAlert>{error}</FormAlert> : null}
      </section>

      <dl className="flex flex-col rounded-lg bg-surface px-xl py-md">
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

      <section className="flex flex-col gap-md">
        <div className="flex flex-wrap items-baseline justify-between gap-md">
          <h2 className="text-heading">История</h2>
          <Link
            to={AUDIT_PATH}
            search={{ orgId: org.id }}
            className="flex min-h-touch items-center text-small text-brand underline-offset-4 hover:underline"
          >
            Весь журнал магазина
          </Link>
        </div>
        <ol className="flex flex-col rounded-lg bg-surface px-xl py-md">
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
                {h.actorPhone ? ` · ${prettyPhone(h.actorPhone)}` : ""}
              </span>
              {h.reason ? <span className="text-small">Причина: «{h.reason}»</span> : null}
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

const REASON_MAX = 500;

/** Причина отказа или блокировки — системное модальное окно; Esc закрывает. */
function ReasonDialog({
  spec,
  pending,
  error,
  onCancel,
  onSubmit,
}: {
  spec: ActionSpec;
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
      className="m-auto w-[min(100%-2*var(--space-lg),32rem)] rounded-lg bg-canvas p-0 text-ink backdrop:bg-scrim"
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
          <Label htmlFor={fieldId}>Причина — её увидит владелец магазина</Label>
          <textarea
            id={fieldId}
            rows={4}
            maxLength={REASON_MAX}
            value={reason}
            autoFocus
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={tried && empty ? true : undefined}
            aria-describedby={`${fieldId}-hint`}
            className="min-h-[112px] rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand aria-invalid:border-danger"
          />
          <p id={`${fieldId}-hint`} className="text-small text-mute">
            {spec.reason?.hint}. {reason.length} из {REASON_MAX}.
          </p>
          {tried && empty ? <FormAlert>Напишите причину</FormAlert> : null}
          {error ? <FormAlert>{error}</FormAlert> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-sm">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Отмена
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
