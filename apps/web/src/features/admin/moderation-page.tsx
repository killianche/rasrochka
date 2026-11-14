// Админка → «Проверка витрины» (E3.3, D-061, D-129): логотипы и товары на
// проверке — сначала те, что скрыты от покупателей (новый магазин, после
// отказа), потом старые. «Показать» — сразу; «Отклонить» — с причиной, её
// увидит магазин. Решают superadmin и moderator со вторым шагом входа.
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCanAdmin } from "@/access/can";
import {
  adminModerationOptions,
  type ModerationDecision,
  type ModerationQueue,
  moderateLogo,
  moderateProduct,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { Store } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import { failureText } from "@/features/auth/form-alert";
import { ReasonDialog } from "./reason-dialog";

const M = t.admin.moderation;

/** id — товар или магазин; version — updatedAt товара или id файла логотипа из очереди. */
type Target = { kind: "product" | "logo"; id: string; version: string };

export function AdminModerationPage() {
  const queue = useQuery(adminModerationOptions());
  const canDecide = useCanAdmin("showcase.moderate");
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<Target | null>(null);
  const decide = useMutation({
    mutationFn: ({
      target,
      decision,
      reason,
    }: {
      target: Target;
      decision: ModerationDecision;
      reason?: string;
    }) =>
      target.kind === "product"
        ? moderateProduct(target.id, target.version, decision, reason)
        : moderateLogo(target.id, target.version, decision, reason),
    onSuccess: () => {
      setAsking(null);
      void queryClient.invalidateQueries({ queryKey: adminModerationOptions().queryKey });
    },
    // 409 — товар или логотип поменялся после очереди (или решение уже есть):
    // очередь обновляется сама, модератор смотрит новую версию.
    onError: (error) => {
      if (error instanceof ApiFailure && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: adminModerationOptions().queryKey });
      }
    },
  });
  const run = (target: Target, decision: ModerationDecision, reason?: string) =>
    decide.mutate({ target, decision, ...(reason === undefined ? {} : { reason }) });
  const busy = (id: string) => decide.isPending && decide.variables?.target.id === id;

  return (
    <Page title={t.sections["admin-moderation"].title}>
      {queue.data === undefined ? (
        queue.isError ? (
          <ErrorState
            error={queue.error}
            onRetry={() => void queue.refetch()}
            retrying={queue.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : queue.data.products.length === 0 && queue.data.logos.length === 0 ? (
        <StateCard icon={Store} art="store" title={M.emptyTitle}>
          <p>{M.emptyText}</p>
        </StateCard>
      ) : (
        <div className="flex flex-col gap-xl">
          {canDecide ? null : <p className="text-small text-mute">{M.readOnly}</p>}
          {decide.isError && asking === null ? (
            <p role="alert" className="text-small text-danger-ink">
              {failureText(decide.error, 0)}
            </p>
          ) : null}
          {queue.data.logos.length > 0 ? (
            <section className="flex flex-col gap-md" aria-labelledby="moderation-logos">
              <h2 id="moderation-logos" className="text-heading">
                {M.logos}
              </h2>
              <ul className="flex flex-col gap-md">
                {queue.data.logos.map((logo) => (
                  <LogoItem
                    key={logo.orgId}
                    logo={logo}
                    canDecide={canDecide}
                    busy={busy(logo.orgId)}
                    onApprove={() =>
                      run({ kind: "logo", id: logo.orgId, version: logo.fileId }, "approve")
                    }
                    onReject={() =>
                      setAsking({ kind: "logo", id: logo.orgId, version: logo.fileId })
                    }
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {queue.data.products.length > 0 ? (
            <section className="flex flex-col gap-md" aria-labelledby="moderation-products">
              <h2 id="moderation-products" className="text-heading">
                {M.products}
                <span className="ml-sm text-small text-mute">
                  {M.productsTotal(queue.data.productsTotal)}
                </span>
              </h2>
              <ul className="flex flex-col gap-md">
                {queue.data.products.map((p) => (
                  <ProductItem
                    key={p.id}
                    product={p}
                    canDecide={canDecide}
                    busy={busy(p.id)}
                    onApprove={() =>
                      run({ kind: "product", id: p.id, version: p.updatedAt }, "approve")
                    }
                    onReject={() => setAsking({ kind: "product", id: p.id, version: p.updatedAt })}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
      {asking ? (
        <ReasonDialog
          spec={{
            label: M.reject,
            variant: "danger",
            reason: asking.kind === "product" ? M.rejectProduct : M.rejectLogo,
          }}
          pending={decide.isPending}
          error={decide.isError ? failureText(decide.error, 0) : null}
          onCancel={() => {
            setAsking(null);
            decide.reset();
          }}
          onSubmit={(reason) => run(asking, "reject", reason)}
        />
      ) : null}
    </Page>
  );
}

interface Actions {
  canDecide: boolean;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}

function Decide({
  canDecide,
  busy,
  onApprove,
  onReject,
  approveLabel,
}: Actions & { approveLabel: string }) {
  if (!canDecide) return null;
  return (
    <div className="flex flex-wrap gap-sm">
      <Button type="button" disabled={busy} onClick={onApprove}>
        {busy ? <Spinner /> : null}
        {approveLabel}
      </Button>
      <Button type="button" variant="danger" disabled={busy} onClick={onReject}>
        {M.reject}
      </Button>
    </div>
  );
}

function LogoItem({ logo, ...actions }: Actions & { logo: ModerationQueue["logos"][number] }) {
  return (
    <li className="flex flex-col gap-md p-lg card">
      <span className="text-body-strong">{logo.name}</span>
      <div className="flex flex-wrap gap-lg">
        {[
          { label: M.currentLogo, url: logo.currentUrl },
          { label: M.newLogo, url: logo.url },
        ].map(({ label, url }) => (
          <figure key={label} className="flex flex-col items-center gap-xs">
            {url ? (
              <img
                src={url}
                alt={`${label}: ${logo.name}`}
                className="size-product-photo-thumb rounded-md object-cover ring-1 ring-hairline"
              />
            ) : (
              <div className="flex size-product-photo-thumb items-center justify-center rounded-md bg-surface-2 text-small text-mute">
                {M.noLogo}
              </div>
            )}
            <figcaption className="text-small text-mute">{label}</figcaption>
          </figure>
        ))}
      </div>
      <Decide {...actions} approveLabel={M.approveLogo} />
    </li>
  );
}

function ProductItem({
  product: p,
  ...actions
}: Actions & { product: ModerationQueue["products"][number] }) {
  return (
    <li className="flex flex-col gap-md p-lg card">
      <div className="flex flex-wrap items-center gap-sm">
        <span className="text-body-strong">{p.title}</span>
        <Tag tone={p.shown ? "mute" : "warning"}>{p.shown ? M.shownBadge : M.hiddenBadge}</Tag>
      </div>
      <span className="text-small text-mute">
        {[
          formatRub(BigInt(p.priceKop)),
          p.category,
          p.store.name,
          p.store.trusted ? M.trustedStore : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {p.photos.length > 0 ? (
        <ul className="flex flex-wrap gap-sm" aria-label={M.photosLabel(p.title)}>
          {p.photos.map((f) => (
            <li key={f.url}>
              <a href={f.url} target="_blank" rel="noreferrer">
                <img
                  src={f.thumbUrl}
                  alt=""
                  className="size-product-photo-thumb rounded-md object-cover ring-1 ring-hairline"
                />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {p.description ? <p className="line-clamp-4 text-small">{p.description}</p> : null}
      {p.attributes.length > 0 ? (
        <p className="text-small text-mute">
          {p.attributes.map((a) => `${a.name}: ${a.value}`).join(" · ")}
        </p>
      ) : null}
      {p.previousReason ? (
        <p className="text-small text-warning-ink">{M.previousReason(p.previousReason)}</p>
      ) : null}
      <Decide {...actions} approveLabel={M.approve} />
    </li>
  );
}
