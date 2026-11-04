// Карточка договора (08 §3 «Договор»): шапка (номер, статус, клиент, итог),
// график, товары, поручители, документы (PDF на 5 минут, «Распечатать»),
// платежи и журнал. Черновик и «на подтверждении» — «Продолжить оформление»;
// отмена — по правилам базы (черновик, на подписи или сутки без платежей).
import { formatRub } from "@rasrochka/core";
import { CONTRACTS } from "@rasrochka/rules";
import { formatDate, formatDateTime, formatPhoneE164, nameOrPhone, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ContractCard,
  cancelContractWithReason,
  contractKey,
  contractQueryOptions,
  type Payment,
  paymentsQueryOptions,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { fullName } from "@/features/clients/client-form";
import { AcceptDialog } from "@/features/payments/accept-dialog";
import { ReverseDialog } from "@/features/payments/reverse-dialog";
import { openDocument, ScheduleTable, StatusBadge, TotalsBlock } from "./parts";

const CONTRACTS_PATH: string = sectionById("contracts").path;
const C = t.contracts.card;

const textareaClass =
  "min-h-reason rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand aria-invalid:border-danger";

export function ContractCardPage({ id }: { id: string }) {
  const contract = useQuery(contractQueryOptions(id));
  const back = (
    <Link
      to={CONTRACTS_PATH}
      className={buttonVariants({ variant: "link", className: "self-start" })}
    >
      <ArrowLeft className="size-icon-md" aria-hidden="true" />
      {t.sections.contracts.title}
    </Link>
  );
  if (contract.data === undefined) {
    if (contract.error instanceof ApiFailure && contract.error.status === 404) {
      return (
        <StateCard icon={FileText} title={t.api.contracts.notFound} titleLevel={1} action={back}>
          <p>{t.contracts.list.notFoundText}</p>
        </StateCard>
      );
    }
    return contract.isError ? (
      <ErrorState
        error={contract.error}
        onRetry={() => void contract.refetch()}
        retrying={contract.isFetching}
      />
    ) : (
      <PageSkeleton />
    );
  }
  return <Card card={contract.data} back={back} />;
}

function Card({ card, back }: { card: ContractCard; back: React.ReactNode }) {
  const canCreate = useCan("contracts.create");
  const canDocs = useCan("contracts.documents");
  const [docError, setDocError] = useState<unknown>(null);
  const pdf = card.documents.findLast((d) => d.kind === "contract_pdf");
  const inProgress = card.status === "draft" || card.status === "awaiting_signature";
  const statuses = Object.fromEntries(
    card.schedule.map((r) => [
      r.seq,
      [
        C.installmentStatus[r.status as keyof typeof C.installmentStatus] ?? "",
        // «оплачено …» — только когда оплачен не весь платёж («оплачен» и так видно).
        r.paidKop > 0 && r.paidKop < r.amountKop ? C.paid(formatRub(BigInt(r.paidKop))) : "",
      ]
        .filter(Boolean)
        .join(" · "),
    ]),
  );

  return (
    <div className="flex max-w-content flex-col gap-xl">
      {back}
      <header className="rise flex flex-col gap-sm">
        <div className="flex flex-wrap items-center gap-md">
          <h1 className="text-title tabular">{C.title(card.number)}</h1>
          <StatusBadge status={card.status} />
        </div>
        <p className="text-body text-mute">
          <Link
            to="/clients/$personId"
            params={{ personId: card.client.id }}
            className="text-brand hover:underline"
          >
            {fullName(card.client)}
          </Link>
          {card.client.phone ? ` · ${formatPhoneE164(card.client.phone)}` : ""}
        </p>
        {card.confirmationMethod ? (
          <p className="text-small text-mute">{C.signedBy[card.confirmationMethod]}</p>
        ) : null}
        {card.clientDispute && !card.confirmedByClient ? (
          <FormAlert live={false}>
            {C.disputed(
              t.contracts.disputeReason[
                card.clientDispute.reason as keyof typeof t.contracts.disputeReason
              ] ?? card.clientDispute.reason,
            )}
            {card.clientDispute.comment ? ` «${card.clientDispute.comment}». ` : ". "}
            {C.disputedNext}
          </FormAlert>
        ) : null}
        {card.overdueKop > 0 ? (
          <FormAlert live={false}>
            {t.contracts.list.overdue(formatRub(BigInt(card.overdueKop)))}
          </FormAlert>
        ) : null}
        <div className="flex flex-wrap gap-sm pt-sm">
          {inProgress && canCreate ? (
            <Link
              to="/contracts/new"
              search={{ draft: card.id }}
              className={buttonVariants({ variant: "primary" })}
            >
              {card.status === "draft" ? C.continueDraft : C.continueSign}
            </Link>
          ) : null}
          {pdf && canDocs ? (
            <Button
              variant="outline"
              onClick={() => {
                setDocError(null);
                openDocument(card.id, pdf.id).catch(setDocError);
              }}
            >
              <Printer aria-hidden="true" />
              {t.contracts.wizard.print}
            </Button>
          ) : null}
        </div>
        {docError ? (
          <FormAlert>
            {docError instanceof ApiFailure ? docError.message : t.common.somethingWrongRetry}
          </FormAlert>
        ) : null}
      </header>

      <div className="grid items-start gap-lg lg:grid-cols-calculator">
        <div className="flex min-w-0 flex-col gap-lg">
          <Section title={C.schedule}>
            <ScheduleTable
              rows={card.schedule.map((r) => ({
                seq: r.seq,
                dueDate: r.dueDate,
                amountKop: BigInt(r.amountKop),
              }))}
              statuses={statuses}
            />
          </Section>
          <Section title={C.goods}>
            <ul className="flex flex-col gap-sm">
              {card.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-md">
                  <span className="text-body">
                    {i.name}
                    {i.qty > 1 ? ` × ${i.qty}` : ""}
                    {i.serial ? (
                      <span className="block text-small text-mute tabular">{i.serial}</span>
                    ) : null}
                  </span>
                  <span className="text-body tabular">{formatRub(BigInt(i.amountKop))}</span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title={C.guarantors}>
            {card.guarantors.length === 0 ? (
              <p className="text-body text-mute">{C.noGuarantors}</p>
            ) : (
              <ul className="flex flex-col gap-xs">
                {card.guarantors.map((g) => (
                  <li key={g.personId} className="text-body">
                    {fullName(g)}
                    {g.relation ? <span className="text-mute"> · {g.relation}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <PaymentsSection card={card} />
          <Section title={C.documents}>
            {!canDocs ? (
              <p className="text-body text-mute">{t.domain.deniedBy("contracts.documents")}</p>
            ) : card.documents.length === 0 ? (
              <p className="text-body text-mute">—</p>
            ) : (
              <ul className="flex flex-col gap-xs">
                {card.documents.map((d) => (
                  <li key={d.id}>
                    <Button
                      variant="link"
                      onClick={() => {
                        setDocError(null);
                        openDocument(card.id, d.id).catch(setDocError);
                      }}
                    >
                      <FileText className="size-icon-md" aria-hidden="true" />
                      {C.document[d.kind]} · {formatDateTime(d.createdAt)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={C.journal}>
            <ol className="flex flex-col gap-xs">
              {card.events.map((e) => (
                <li key={e.id} className="flex flex-col text-small">
                  <span className="text-body">
                    {t.contracts.events[e.type] ?? t.contracts.events.other}
                  </span>
                  <span className="text-mute">
                    {formatDateTime(e.createdAt)}
                    {e.actorName ? ` · ${nameOrPhone(e.actorName)}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
          <CancelBlock card={card} />
        </div>
        <aside className="flex flex-col gap-lg rounded-lg bg-surface p-xl lg:sticky lg:top-xl">
          <TotalsBlock
            totals={{
              priceKop: BigInt(card.priceKop),
              downKop: BigInt(card.downKop),
              markupKop: BigInt(card.markupKop),
              totalKop: BigInt(card.totalKop),
              remainingKop: BigInt(card.remainingKop),
              regularKop: BigInt(card.schedule[0]?.amountKop ?? 0),
              lastKop: BigInt(card.schedule.at(-1)?.amountKop ?? 0),
              termMonths: card.termMonths,
              markupShareBp: card.markupShareBp,
            }}
          />
          {card.createdByName ? (
            <p className="text-small text-mute">{C.createdBy(nameOrPhone(card.createdByName))}</p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/**
 * Платежи (E1.5): «Принять платёж» по действующему договору, строки с тем, кто
 * принял, разнесением и сторно (кнопка — только если этому сотруднику можно:
 * правила PAYMENTS.reverse, решает сервер, canReverse).
 */
function PaymentsSection({ card }: { card: ContractCard }) {
  const payments = useQuery(paymentsQueryOptions(card.id));
  const canAccept = useCan("payments.accept");
  const canReverse = useCan("payments.reverse");
  const [accepting, setAccepting] = useState(false);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const P = t.payments;
  const items = payments.data?.items ?? [];
  const next = card.schedule.find((r) => r.paidKop < r.amountKop);
  return (
    <Section title={C.payments}>
      {canAccept && card.status === "active" ? (
        <Button className="self-start" onClick={() => setAccepting(true)}>
          {P.accept.openFull}
        </Button>
      ) : null}
      {payments.isError ? (
        <ErrorState
          error={payments.error}
          onRetry={() => void payments.refetch()}
          retrying={payments.isFetching}
        />
      ) : payments.data === undefined ? (
        <p className="text-body text-mute">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-body text-mute">—</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-md border-b border-hairline py-sm last:border-b-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body">
                  {p.kind === "down_payment" ? P.kind.down_payment : formatDate(p.paidOn)}
                  <span className="text-small text-mute">
                    {" · "}
                    {[
                      P.method[p.method as keyof typeof P.method] ?? p.method,
                      p.status === "confirmed" ? null : P.status[p.status],
                      p.receivedByName ? P.receivedBy(p.receivedByName) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {p.status === "reversed" && p.reversalCode ? (
                  <span className="text-small text-mute">
                    {P.reversedBecause(
                      p.reversalCode === "other" && p.reversalReason
                        ? p.reversalReason
                        : P.reverse.reasons[p.reversalCode],
                    )}
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-sm">
                <span
                  className={
                    p.status === "reversed" || p.status === "rejected"
                      ? "text-body tabular text-mute line-through"
                      : "text-body tabular"
                  }
                >
                  {formatRub(BigInt(p.amountKop))}
                </span>
                {canReverse && p.canReverse ? (
                  <Button variant="ghost" onClick={() => setReversing(p)}>
                    {P.reverse.open}
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {accepting ? (
        <AcceptDialog
          target={{
            contractId: card.id,
            number: card.number,
            clientName: fullName(card.client),
            dueKop:
              card.overdueKop > 0 ? card.overdueKop : next ? next.amountKop - next.paidKop : 0,
            remainingKop: card.remainingKop,
          }}
          onClose={() => setAccepting(false)}
        />
      ) : null}
      {reversing ? <ReverseDialog payment={reversing} onClose={() => setReversing(null)} /> : null}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md rounded-lg bg-surface p-xl">
      <h2 id={id} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Отмена с причиной: черновик, «на подписи» или сутки без платежей (решает база). */
function CancelBlock({ card }: { card: ContractCard }) {
  const canCancel = useCan("contracts.cancel");
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const id = useId();
  const cancel = useMutation({
    mutationFn: () => cancelContractWithReason(card.id, reason.trim()),
    onSuccess: (next) => {
      queryClient.setQueryData(contractKey(next.id), next);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      dialog.current?.close();
    },
  });
  const withinWindow =
    card.status === "active" &&
    card.activatedAt !== null &&
    Date.now() - Date.parse(card.activatedAt) < CONTRACTS.cancelHours * 3_600_000;
  if (
    !canCancel ||
    !(card.status === "draft" || card.status === "awaiting_signature" || withinWindow)
  ) {
    return null;
  }
  const W = t.contracts.wizard;
  return (
    <>
      <Button variant="danger" className="self-start" onClick={() => dialog.current?.showModal()}>
        {W.cancel}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-full max-w-form rounded-lg bg-sheet p-xl text-ink backdrop:bg-scrim"
      >
        <form
          method="dialog"
          className="flex flex-col gap-lg"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) cancel.mutate();
          }}
        >
          <h2 id={`${id}-title`} className="text-heading">
            {W.cancelTitle}
          </h2>
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-reason`}>{W.cancelReason}</Label>
            <textarea
              id={`${id}-reason`}
              className={textareaClass}
              value={reason}
              required
              maxLength={CONTRACTS.reasonMax}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {cancel.error ? (
            <FormAlert>
              {cancel.error instanceof ApiFailure
                ? cancel.error.message
                : t.common.somethingWrongRetry}
            </FormAlert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-sm">
            <Button variant="ghost" onClick={() => dialog.current?.close()}>
              {W.cancelKeep}
            </Button>
            <Button type="submit" variant="danger" disabled={!reason.trim() || cancel.isPending}>
              {W.cancelConfirm}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
