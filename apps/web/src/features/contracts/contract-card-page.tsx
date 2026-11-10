// Карточка договора (08 §3 «Договор»): шапка (номер, статус, клиент, итог),
// график, товары, поручители, документы (PDF на 5 минут, «Распечатать»),
// платежи и журнал. Черновик и «на подтверждении» — «Продолжить оформление»;
// отмена — по правилам базы (черновик, на подписи или сутки без платежей).
import { type ContractVisualState, formatRub, paymentDots, paymentProgress } from "@rasrochka/core";
import {
  ACTION_ICON,
  businessToday,
  CONTRACTS,
  type InstallmentStatus,
  PAYOFF_CERTIFICATE,
} from "@rasrochka/rules";
import { formatDate, formatDateTime, formatPhoneE164, nameOrPhone, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { can, useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ContractCard,
  cancelContractWithReason,
  contractKey,
  contractQueryOptions,
  openPayoffCertificate,
  type Payment,
  paymentsQueryOptions,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { PaymentProgress } from "@/components/charts/payment-progress";
import { PaymentRibbon } from "@/components/charts/payment-ribbon";
import { ClientMark } from "@/components/client-mark";
import { ModalDialog } from "@/components/modal-dialog";
import { RowMenu } from "@/components/row-menu";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { ArrowLeft, ChevronDown, FileCheck, FileText, ICON_BY_NAME } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { MoneyHero } from "@/components/ui/money-hero";
import { StatusPill } from "@/components/ui/status-pill";
import { FormAlert } from "@/features/auth/form-alert";
import { fullName } from "@/features/clients/client-form";
import { AcceptDialog } from "@/features/payments/accept-dialog";
import { ReverseDialog } from "@/features/payments/reverse-dialog";
import { useMe } from "@/features/shell/me-context";
import { type DelinquencyEdit, DelinquencySection, useDelinquencyRights } from "./delinquency";
import { OPERATION_SCREENS, SCREEN_ACTION } from "./operations/screens";
import { openDocument, ScheduleTable, TotalsBlock } from "./parts";
import { useReminder } from "./remind";

const CONTRACTS_PATH: string = sectionById("contracts").path;
const C = t.contracts.card;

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
  const canRemind = useCan("contracts.remind");
  const canAccept = useCan("payments.accept");
  const canPayoff = useCan("contracts.payoffCertificate");
  const delinquency = useDelinquencyRights(card);
  const [docError, setDocError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [marking, setMarking] = useState<DelinquencyEdit>(null);
  const next = card.schedule.find((r) => r.openKop > 0);
  // «Следующий платёж» — только впереди: просроченный уже в пилюле «Просрочка» (снимки цикла 12).
  const upcoming = card.schedule.find((r) => r.openKop > 0 && r.dueDate >= businessToday());
  const pdf = card.documents.findLast((d) => d.kind === "contract_pdf");
  const inProgress = card.status === "draft" || card.status === "awaiting_signature";
  const reminder = useReminder(card.id);
  // Статус строки графика — пилюлей (цикл 12): «впереди» не показываем — дата и так
  // в будущем; «оплачено …» — только когда оплачен не весь платёж.
  const statuses = Object.fromEntries(
    card.schedule.map((r) => {
      const status = r.status as InstallmentStatus;
      const extra = [
        r.paidKop > 0 && r.openKop > 0 ? C.paid(formatRub(BigInt(r.paidKop))) : "",
        r.waivedKop > 0 ? C.waived(formatRub(BigInt(r.waivedKop))) : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return [
        r.seq,
        status === "upcoming" && !extra ? null : (
          <>
            {status === "upcoming" ? null : <StatusPill kind="installment" status={status} />}
            {extra ? <span>{extra}</span> : null}
          </>
        ),
      ];
    }),
  );

  return (
    <div className="flex max-w-content flex-col gap-xl">
      {back}
      <header className="rise flex flex-col gap-sm">
        <div className="flex flex-wrap items-center gap-md">
          <h1 className="text-title tabular">{C.title(card.number)}</h1>
          <StatusPill kind="contract" status={card.status} />
        </div>
        <p className="text-body text-mute">
          <Link
            to="/clients/$personId"
            params={{ personId: card.client.id }}
            className="text-brand hover:underline"
          >
            {fullName(card.client)}
          </Link>{" "}
          <ClientMark mark={card.client.mark} size="sm" />
          {card.client.phone ? ` · ${formatPhoneE164(card.client.phone)}` : ""}
        </p>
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
        {card.status === "active" ? (
          // Главное (цикл 12, А-4): сколько осталось, просрочка — пилюлей рядом,
          // ближайший платёж — тихо. Раньше остаток стоял только внизу в «Итого».
          <MoneyHero
            className="pt-sm"
            label={C.heroRemaining}
            kop={BigInt(card.remainingKop)}
            {...(card.overdueKop > 0
              ? {
                  pill: (
                    <StatusPill
                      kind="installment"
                      status="overdue"
                      label={C.overduePill(formatRub(BigInt(card.overdueKop)))}
                    />
                  ),
                }
              : {})}
            {...(upcoming
              ? {
                  sub: C.nextPayment(
                    formatDate(upcoming.dueDate),
                    formatRub(BigInt(upcoming.openKop)),
                  ),
                }
              : {})}
          />
        ) : null}
        <DelinquencySection card={card} editing={marking} onEdit={setMarking} />
        {/* Главное действие — первым (цикл 11, А-7): у прилавка «Принять платёж» не ищут под графиком. */}
        <div className="flex flex-wrap gap-sm pt-sm">
          {canAccept && card.status === "active" ? (
            <Button onClick={() => setAccepting(true)}>{t.payments.accept.openFull}</Button>
          ) : null}
          {inProgress && canCreate ? (
            <Link
              to="/contracts/new"
              search={{ draft: card.id }}
              className={buttonVariants({ variant: "primary" })}
            >
              {card.status === "draft" ? C.continueDraft : C.continueSign}
            </Link>
          ) : null}
          {canPayoff && PAYOFF_CERTIFICATE.contractStatuses.includes(card.status) ? (
            // Справка «Долга нет» (цикл 11): закрытый договор — главное, что о нём спросят.
            <Button
              aria-label={t.contracts.payoff.openLabel(card.number)}
              onClick={() => {
                setDocError(null);
                openPayoffCertificate(card.id).catch(setDocError);
              }}
            >
              <FileCheck aria-hidden="true" />
              {t.contracts.payoff.open}
            </Button>
          ) : null}
          {/* Печать и напоминание — в «Ещё» (цикл 12, А-4): на виду одна главная кнопка. */}
          <MoreMenu
            card={card}
            onPrint={
              pdf && canDocs
                ? () => {
                    setDocError(null);
                    openDocument(card.id, pdf.id).catch(setDocError);
                  }
                : null
            }
            onRemind={
              card.status === "active" && canRemind && card.client.phone ? reminder.start : null
            }
            remindPending={reminder.pending}
            onCancel={() => setCancelling(true)}
            onMarkOverdue={
              delinquency.canSet && card.delinquency.status === "none"
                ? () => setMarking("set")
                : null
            }
          />
        </div>
        {reminder.dialog}
        {docError ? (
          <FormAlert>
            {docError instanceof ApiFailure ? docError.message : t.common.somethingWrongRetry}
          </FormAlert>
        ) : null}
        {accepting ? (
          <AcceptDialog
            target={{
              contractId: card.id,
              number: card.number,
              clientName: fullName(card.client),
              dueKop: card.overdueKop > 0 ? card.overdueKop : next ? next.openKop : 0,
              remainingKop: card.remainingKop,
            }}
            onClose={() => setAccepting(false)}
          />
        ) : null}
      </header>

      <PaymentsGlance card={card} />

      <div className="grid grid-cols-1 items-start gap-lg lg:grid-cols-calculator">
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
          <PaymentsSection card={card} />
          {/* Подробнее (цикл 12, А-4): справочное и служебное — не пропало, а не мозолит глаз. */}
          <Details hint={C.detailsHint}>
            {card.confirmationMethod ? (
              <p className="text-small text-mute">{C.signedBy[card.confirmationMethod]}</p>
            ) : null}
            <Section title={C.goods} sub>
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
            <Section title={C.guarantors} sub>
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
            <Section title={C.documents} sub>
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
            <Section title={C.journal} sub>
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
          </Details>
          {cancelling ? <CancelDialog card={card} onClose={() => setCancelling(false)} /> : null}
        </div>
        <aside className="flex flex-col gap-lg rounded-lg bg-surface p-xl lg:sticky lg:top-xl">
          <TotalsBlock
            totals={{
              priceKop: BigInt(card.priceKop),
              downKop: BigInt(card.downKop),
              markupKop: BigInt(card.markupKop),
              totalKop: BigInt(card.totalKop),
              remainingKop: BigInt(card.remainingKop),
              // По действующему графику, а не по первой строке и сроку подписи:
              // после нового графика (старые записи) платежей другое число и первая строка бывает частью.
              regularKop: typicalAmount(card.schedule.map((r) => r.amountKop)),
              lastKop: BigInt(card.schedule.at(-1)?.amountKop ?? 0),
              termMonths: card.schedule.length || card.termMonths,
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
 * Платежи (E1.5): строки с тем, кто принял, разнесением и сторно
 * («Принять платёж» — главная кнопка в шапке карточки, цикл 11) (кнопка — только если этому сотруднику можно:
 * правила PAYMENTS.reverse, решает сервер, canReverse).
 */
function PaymentsSection({ card }: { card: ContractCard }) {
  const payments = useQuery(paymentsQueryOptions(card.id));
  const canReverse = useCan("payments.reverse");
  const [reversing, setReversing] = useState<Payment | null>(null);
  const P = t.payments;
  const items = payments.data?.items ?? [];
  return (
    <Section title={C.payments}>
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
                {p.status === "confirmed" ? null : <StatusPill kind="payment" status={p.status} />}
                {/* Сторно — необратимое: в «⋯» строки, как возврат у Stripe (цикл 12, А-4). */}
                <RowMenu
                  who={`${formatRub(BigInt(p.amountKop))} · ${formatDate(p.paidOn)}`}
                  actions={
                    canReverse && p.canReverse
                      ? [
                          {
                            key: "reverse",
                            label: P.reverse.open,
                            icon: ICON_BY_NAME[ACTION_ICON.reverse],
                            onSelect: () => setReversing(p),
                          },
                        ]
                      : []
                  }
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      {reversing ? <ReverseDialog payment={reversing} onClose={() => setReversing(null)} /> : null}
    </Section>
  );
}

function Section({
  title,
  sub = false,
  children,
}: {
  title: string;
  /** Раздел внутри «Подробнее»: без своей карточки, заголовок тише. */
  sub?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={sub ? "flex flex-col gap-sm" : "flex flex-col gap-md rounded-lg bg-surface p-xl"}
    >
      <h2 id={id} className={sub ? "text-body-strong" : "text-heading"}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * «Ещё» (08 §3 «Договор»): операции после подписи — по правам роли
 * (OPERATION_ACTION) и состоянию договора; отмена — черновик, «на подписи» или
 * до срока с сервера (cancelUntil), после — пункт серым с причиной.
 */
function MoreMenu({
  card,
  onCancel,
  onMarkOverdue,
  onPrint,
  onRemind,
  remindPending,
}: {
  card: ContractCard;
  onCancel: () => void;
  /** «Распечатать договор» (цикл 12): было кнопкой рядом с главной. */
  onPrint: (() => void) | null;
  /** «Напомнить» (цикл 12): было кнопкой рядом с главной. */
  onRemind: (() => void) | null;
  /** Текст напоминания ещё готовится — пункт закрыт, второй запрос не уйдёт. */
  remindPending: boolean;
  /** «Отметить просрочку» (цикл 11, А-7) — редкое действие, в меню; null — нельзя. */
  onMarkOverdue: (() => void) | null;
}) {
  const me = useMe();
  const navigate = useNavigate();
  const M = t.operations.menu;
  const active = card.status === "active";
  const screens = active ? OPERATION_SCREENS.filter((s) => can(me, SCREEN_ACTION[s])) : [];
  const canCancel = can(me, "contracts.cancel");
  const early = card.status === "draft" || card.status === "awaiting_signature";
  const cancelOpen = canCancel && (early || card.cancelUntil !== null);
  const cancelShown = canCancel && (early || active);
  if (screens.length === 0 && !cancelShown && !onMarkOverdue && !onPrint && !onRemind) return null;
  const paid = card.schedule.some((r) => r.paidKop > 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="soft" aria-label={M.label}>
          {M.open}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onPrint ? (
          <DropdownMenuItem onSelect={onPrint}>
            <Icon name={ACTION_ICON.print} size="md" />
            {C.printMenu}
          </DropdownMenuItem>
        ) : null}
        {onRemind ? (
          <DropdownMenuItem
            onSelect={onRemind}
            disabled={remindPending}
            aria-label={t.reminders.buttonLabel(fullName(card.client))}
          >
            <Icon name={ACTION_ICON.message} size="md" />
            {t.reminders.button}
          </DropdownMenuItem>
        ) : null}
        {screens.map((s) => (
          <DropdownMenuItem
            key={s}
            onSelect={() =>
              void navigate({
                to: "/contracts/$contractId/change/$screen",
                params: { contractId: card.id, screen: s },
              })
            }
          >
            {M[s]}
          </DropdownMenuItem>
        ))}
        {onMarkOverdue ? (
          <DropdownMenuItem onSelect={onMarkOverdue}>{t.delinquency.set}</DropdownMenuItem>
        ) : null}
        {cancelShown ? (
          <>
            <DropdownMenuItem disabled={!cancelOpen} onSelect={onCancel} className="text-danger">
              {M.cancel}
            </DropdownMenuItem>
            <DropdownMenuLabel>
              {cancelOpen
                ? card.cancelUntil
                  ? M.cancelUntil(formatDateTime(card.cancelUntil))
                  : null
                : paid
                  ? M.cancelPaid
                  : M.cancelLate}
            </DropdownMenuLabel>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Отмена с причиной: черновик, «на подписи» или до срока с сервера (решает база). */
function CancelDialog({ card, onClose }: { card: ContractCard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const me = useMe();
  const [reason, setReason] = useState("");
  const id = useId();
  const cancel = useMutation({
    mutationFn: () => cancelContractWithReason(card.id, reason.trim()),
    onSuccess: (next) => {
      queryClient.setQueryData(contractKey(next.id), next);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      onClose();
    },
  });
  const W = t.contracts.wizard;
  return (
    <ModalDialog title={W.cancelTitle} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) cancel.mutate();
          }}
        >
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-reason`}>{W.cancelReason}</Label>
            <Textarea
              id={`${id}-reason`}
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
          {cancel.error instanceof ApiFailure &&
          cancel.error.code === "contract.cancel_too_late" &&
          can(me, "contracts.return") ? (
            <Link
              to="/contracts/$contractId/change/$screen"
              params={{ contractId: card.id, screen: "return" }}
              className={buttonVariants({ variant: "outline", className: "self-start" })}
            >
              {t.operations.menu.return}
            </Link>
          ) : null}
          <div className="flex flex-wrap justify-end gap-sm">
            <Button variant="ghost" type="button" onClick={onClose}>
              {W.cancelKeep}
            </Button>
            <Button type="submit" variant="danger" disabled={!reason.trim() || cancel.isPending}>
              {W.cancelConfirm}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

/**
 * «На каком этапе оплата» (цикл 10, угол Б): полоса «оплачено 1 из 3 · 10 000 из
 * 22 000 ₽» и лента точек — сверху, до графика текстом. Логика — ядро.
 */
function PaymentsGlance({ card }: { card: ContractCard }) {
  if (
    card.schedule.length === 0 ||
    card.status === "draft" ||
    card.status === "awaiting_signature"
  ) {
    return null;
  }
  const state = card.status as ContractVisualState;
  return (
    <section
      aria-label={C.schedule}
      className="rise flex flex-col gap-md rounded-lg bg-surface p-lg"
      style={{ ["--rise-step" as string]: 1 }}
    >
      <PaymentProgress progress={paymentProgress(card.schedule, state)} />
      <PaymentRibbon dots={paymentDots(card.schedule, state)} legend />
    </section>
  );
}

/** Обычный платёж графика: сумма, что встречается чаще всех (последний не в счёт). */
function typicalAmount(amounts: readonly number[]): bigint {
  const body = amounts.length > 1 ? amounts.slice(0, -1) : amounts;
  const seen = new Map<number, number>();
  for (const a of body) seen.set(a, (seen.get(a) ?? 0) + 1);
  let best = body[0] ?? 0;
  for (const [a, n] of seen) if (n > (seen.get(best) ?? 0)) best = a;
  return BigInt(best);
}
