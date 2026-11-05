// Экран операции над договором (E1.9, D-083; раскадровка — разбор цикла 7):
// поля решения → «было / станет» от сервера (ядро) → итог крупно → причина →
// одна главная кнопка → «Готово» и лист для печати. Ключ повтора — один на
// экран: второе нажатие и повтор после обрыва не сделают операцию дважды.
import { formatRub } from "@rasrochka/core";
import {
  businessToday,
  CONTRACT_OPS,
  defaultFirstDue,
  OPERATION_REASONS,
  PAYMENTS,
  type PaymentMethod,
  reasonNeedsText,
} from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, FileText } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { useCan } from "@/access/can";
import {
  applyOperation,
  type ContractCard,
  contractQueryOptions,
  type OperationApplied,
  type OperationKind,
  type OperationPreview,
  type OperationRequest,
  previewOperation,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { BeforeAfter, Verdict } from "@/components/before-after";
import { ChoiceChips } from "@/components/choice-chips";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { fullName } from "@/features/clients/client-form";
import { invalidateMoney } from "@/features/payments/invalidate";
import { moneyText, parseMoneyKop } from "@/features/payments/money";
import { moneyErrorText, retryLabel } from "@/features/payments/money-error";
import { openDocument } from "../parts";
import { type OperationScreen, SCREEN_ACTION } from "./screens";

const O = t.operations;
const textareaClass =
  "min-h-reason rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand";
const selectClass = "min-h-touch rounded-md border border-field-edge bg-canvas px-md text-body";

export function OperationPage({ id, screen }: { id: string; screen: OperationScreen }) {
  const contract = useQuery(contractQueryOptions(id));
  const back = (
    <Link
      to="/contracts/$contractId"
      params={{ contractId: id }}
      className={buttonVariants({ variant: "link", className: "self-start" })}
    >
      <ArrowLeft className="size-icon-md" aria-hidden="true" />
      {contract.data ? O.page.back(contract.data.number) : t.sections.contracts.title}
    </Link>
  );
  if (contract.data === undefined) {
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
  return <Operation card={contract.data} screen={screen} back={back} />;
}

function Operation({
  card,
  screen,
  back,
}: {
  card: ContractCard;
  screen: OperationScreen;
  back: React.ReactNode;
}) {
  const allowed = useCan(SCREEN_ACTION[screen]);
  const canDiscount = useCan(CONTRACT_OPS.earlyPayoff.discountAction);
  const queryClient = useQueryClient();
  const formId = useId();
  const [key] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<OperationApplied | null>(null);

  // ------------------------------------------------------------ решение человека
  const open = card.schedule.filter((r) => r.openKop > 0);
  const [returnKind, setReturnKind] = useState<"return_full" | "return_partial">("return_full");
  const kind: OperationKind = screen === "return" ? returnKind : screen;
  const [amountText, setAmountText] = useState("");
  const [discountText, setDiscountText] = useState("");
  const [method, setMethod] = useState<PaymentMethod>(PAYMENTS.defaultMethod);
  const [fromSeq, setFromSeq] = useState(open[0]?.seq ?? 1);
  const [payments, setPayments] = useState(Math.max(open.length, 1));
  const [firstDue, setFirstDue] = useState(() =>
    defaultFirstDue(businessToday()).replace(/\d{2}$/, String(card.paymentDay).padStart(2, "0")),
  );
  const reasons = OPERATION_REASONS[kind];
  // Покупатель просит отсрочку (E1.10): причина — «трудности», заявление закроется
  // вместе с отсрочкой (база, 0031).
  const asking = card.hardship.requests.find((r) => r.status === "open");
  const [reason, setReason] = useState<string>(
    kind === "restructure" && asking && (reasons as readonly string[]).includes("hardship")
      ? "hardship"
      : reasons[0],
  );
  const [reasonText, setReasonText] = useState("");
  const amount = parseMoneyKop(amountText);
  const discount = discountText.trim() === "" ? 0 : parseMoneyKop(discountText);
  const needsReason = kind !== "early_payoff" || (discount ?? 0) > 0;
  const reasonMissing = needsReason && reasonNeedsText(reason) && reasonText.trim() === "";
  const activeReason = (reasons as readonly string[]).includes(reason) ? reason : reasons[0];

  const request = buildRequest();
  function buildRequest(): OperationRequest | null {
    const why = needsReason
      ? { reason: activeReason, reasonText: reasonText.trim() || null }
      : { reasonText: null };
    switch (kind) {
      case "early_payoff":
        return discount === null
          ? null
          : ({ kind, discountKop: discount, method, ...why } as OperationRequest);
      case "restructure":
        return payments >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(firstDue)
          ? ({ kind, fromSeq, payments, firstDueDate: firstDue, ...why } as OperationRequest)
          : null;
      case "forgive":
      case "return_partial":
        return amount === null || amount <= 0
          ? null
          : ({ kind, amountKop: amount, ...why } as OperationRequest);
      case "return_full":
        return { kind, ...why } as OperationRequest;
    }
  }
  const deferred = useDeferredValue(request);
  const preview = useQuery({
    queryKey: ["operation-preview", card.id, deferred],
    queryFn: ({ signal }) => previewOperation(card.id, deferred as OperationRequest, signal),
    enabled: deferred !== null && allowed && card.status === "active" && done === null,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const apply = useMutation({
    mutationFn: () =>
      applyOperation(card.id, key, {
        ...(request as OperationRequest),
        expectedRemainingKop: preview.data?.before.remainingKop ?? card.remainingKop,
      }),
    onSuccess: (out) => {
      setDone(out);
      queryClient.setQueryData(contractQueryOptions(card.id).queryKey, out.card);
      invalidateMoney(queryClient, card.id);
      void queryClient.invalidateQueries({ queryKey: ["hardship"] });
    },
    onError: (error) => {
      // Другой сотрудник успел принять платёж — показать свежее «было / станет».
      if (error instanceof ApiFailure && error.code === "operation.changed") {
        void preview.refetch();
        invalidateMoney(queryClient, card.id);
      }
    },
  });

  // «Готово» — первым: досрочка, возврат и прощение всего остатка закрывают договор,
  // и карточка в кэше уже не «действует» (ревью цикла 7).
  if (done !== null) {
    return <Done card={card} done={done} back={back} kind={kind} />;
  }

  if (!allowed || card.status !== "active") {
    return (
      <div className="flex max-w-content flex-col gap-xl">
        {back}
        <StateCard icon={FileText} title={O.title[kind]} titleLevel={1}>
          <p>{allowed ? O.page.notActive : O.page.noRight}</p>
        </StateCard>
      </div>
    );
  }

  const head = O.page.head(fullName(card.client), formatRub(BigInt(card.remainingKop)));
  const p = preview.data;
  const ready = p !== undefined && !preview.isError && request !== null && !reasonMissing;
  return (
    <div className="flex max-w-content flex-col gap-xl">
      {back}
      <header className="rise flex flex-col gap-xs">
        <h1 className="text-title">{O.title[kind]}</h1>
        <p className="text-body text-mute tabular">
          {head}
          {card.overdueKop > 0 ? ` · ${O.page.overdue(formatRub(BigInt(card.overdueKop)))}` : ""}
        </p>
        {kind === "restructure" && asking ? (
          <p className="text-small text-brand-soft-ink">
            {[
              t.hardship.org.fromHardship,
              t.hardship.buyerReasons[asking.reasonCode],
              asking.message ? `«${asking.message}»` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </header>

      <form
        id={formId}
        className="grid items-start gap-lg lg:grid-cols-calculator"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) apply.mutate();
        }}
      >
        <div className="flex min-w-0 flex-col gap-lg rounded-lg bg-surface p-xl">
          {screen === "return" ? (
            <ChoiceChips
              legend={O.title.return_full}
              value={returnKind}
              onChange={setReturnKind}
              options={[
                { value: "return_full", label: O.returns.full },
                { value: "return_partial", label: O.returns.partial },
              ]}
            />
          ) : null}
          {kind === "return_full" ? (
            <p className="text-small text-mute">{O.returns.fullHint}</p>
          ) : null}
          {kind === "return_partial" ? (
            <p className="text-small text-mute">{O.returns.partialHint}</p>
          ) : null}

          {kind === "early_payoff" ? (
            <>
              <p className="text-body">
                {O.earlyPayoff.remaining}:{" "}
                <span className="text-body-strong tabular">
                  {formatRub(BigInt(card.remainingKop))}
                </span>
              </p>
              {canDiscount ? (
                <MoneyField
                  label={O.earlyPayoff.discount}
                  hint={O.earlyPayoff.discountHint}
                  value={discountText}
                  onChange={setDiscountText}
                  invalid={discount === null}
                />
              ) : (
                <p className="text-small text-mute">{O.earlyPayoff.discountOwnerOnly}</p>
              )}
              <ChoiceChips
                legend={O.earlyPayoff.method}
                value={method}
                onChange={setMethod}
                options={PAYMENTS.methods.map((m) => ({ value: m, label: t.payments.method[m] }))}
              />
              <p className="text-small text-mute">{O.earlyPayoff.partHint}</p>
            </>
          ) : null}

          {kind === "restructure" ? (
            <>
              <div className="flex flex-col gap-xs">
                <Label htmlFor={`${formId}-from`}>{O.restructure.from}</Label>
                <select
                  id={`${formId}-from`}
                  className={selectClass}
                  value={fromSeq}
                  onChange={(e) => setFromSeq(Number(e.target.value))}
                >
                  {open.map((r) => (
                    <option key={r.seq} value={r.seq}>
                      {O.restructure.fromOption(
                        formatDate(r.dueDate),
                        formatRub(BigInt(r.openKop)),
                      )}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-xs">
                <Label htmlFor={`${formId}-n`}>{O.restructure.payments}</Label>
                <div className="flex items-center gap-sm">
                  <Button
                    type="button"
                    variant="soft"
                    aria-label={O.restructure.fewer}
                    disabled={payments <= 1}
                    onClick={() => setPayments((n) => Math.max(1, n - 1))}
                  >
                    −
                  </Button>
                  <Input
                    id={`${formId}-n`}
                    inputMode="numeric"
                    className="w-20 text-center tabular"
                    value={String(payments)}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, ""));
                      setPayments(Math.min(CONTRACT_OPS.restructure.paymentsMax, Math.max(0, n)));
                    }}
                  />
                  <Button
                    type="button"
                    variant="soft"
                    aria-label={O.restructure.more}
                    disabled={payments >= CONTRACT_OPS.restructure.paymentsMax}
                    onClick={() =>
                      setPayments((n) => Math.min(CONTRACT_OPS.restructure.paymentsMax, n + 1))
                    }
                  >
                    +
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-xs">
                <Label htmlFor={`${formId}-due`}>{O.restructure.firstDue}</Label>
                <Input
                  id={`${formId}-due`}
                  type="date"
                  className="tabular"
                  value={firstDue}
                  onChange={(e) => setFirstDue(e.target.value)}
                />
              </div>
            </>
          ) : null}

          {kind === "forgive" || kind === "return_partial" ? (
            <MoneyField
              label={kind === "forgive" ? O.forgive.amount : O.returns.amount}
              hint={O.forgive.fromEnd}
              value={amountText}
              onChange={setAmountText}
              invalid={amountText.trim() !== "" && (amount === null || amount <= 0)}
              quick={
                kind === "forgive"
                  ? {
                      label: O.forgive.all,
                      onClick: () => setAmountText(moneyText(card.remainingKop)),
                    }
                  : undefined
              }
            />
          ) : null}

          {needsReason ? (
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${formId}-reason`}>{O.page.reason}</Label>
              <select
                id={`${formId}-reason`}
                className={selectClass}
                value={activeReason}
                onChange={(e) => setReason(e.target.value)}
              >
                {reasons.map((r) => (
                  <option key={r} value={r}>
                    {O.reasons[r]}
                  </option>
                ))}
              </select>
              <Label htmlFor={`${formId}-text`} className="mt-sm">
                {reasonNeedsText(activeReason) ? O.page.reasonTextRequired : O.page.reasonText}
              </Label>
              <textarea
                id={`${formId}-text`}
                className={textareaClass}
                value={reasonText}
                maxLength={CONTRACT_OPS.reasonMax}
                aria-invalid={reasonMissing ? true : undefined}
                onChange={(e) => setReasonText(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-lg lg:sticky lg:top-xl">
          {preview.isError ? (
            <FormAlert>
              {preview.error instanceof ApiFailure
                ? preview.error.message
                : t.common.somethingWrongRetry}
            </FormAlert>
          ) : p === undefined ? (
            <p className="text-body text-mute" aria-live="polite">
              {request === null ? O.page.fillIn : O.page.loading}
            </p>
          ) : (
            <PreviewBlock preview={p} card={card} kind={kind} />
          )}
          {apply.error ? <FormAlert>{moneyErrorText(apply.error)}</FormAlert> : null}
          <Button
            type="submit"
            form={formId}
            // Пока «станет» — от прежнего ввода (ввод опережает предпросмотр), не применять.
            disabled={
              !ready ||
              apply.isPending ||
              preview.isFetching ||
              preview.isPlaceholderData ||
              deferred !== request
            }
            className="h-auto min-h-touch max-w-full whitespace-normal"
          >
            {apply.isPending ? <Spinner /> : null}
            {retryLabel(apply.error, submitLabel(kind, p, amount))}
          </Button>
        </div>
      </form>
    </div>
  );
}

function submitLabel(kind: OperationKind, p: OperationPreview | undefined, amount: number | null) {
  switch (kind) {
    case "early_payoff":
      return O.earlyPayoff.submit(formatRub(BigInt(p?.payKop ?? 0)));
    case "restructure":
      return O.restructure.submit;
    case "forgive":
      return O.forgive.submit(formatRub(BigInt(amount ?? 0)));
    case "return_partial":
      return O.returns.submitPartial(formatRub(BigInt(amount ?? 0)));
    case "return_full":
      return O.returns.submitFull;
  }
}

/** Было / станет и итог крупно — по ответу сервера. */
function PreviewBlock({
  preview: p,
  card,
  kind,
}: {
  preview: OperationPreview;
  card: ContractCard;
  kind: OperationKind;
}) {
  const V = O.verdict;
  const verdict =
    p.debtDecreaseKop === 0
      ? p.closes
        ? V.payoffSame
        : V.same(formatRub(BigInt(p.after.remainingKop)))
      : V.decrease(formatRub(BigInt(p.debtDecreaseKop)));
  const notes = (
    [
      p.closes && p.debtDecreaseKop > 0 ? V.closes : null,
      kind === "restructure" && p.afterRows.some((r) => r.changed && !r.fresh)
        ? O.restructure.partialNote
        : null,
      kind === "restructure" && card.guarantors.length > 0 ? O.restructure.guarantorNote : null,
      (kind === "forgive" || kind === "return_partial") && card.guarantors.length > 0
        ? O.forgive.guarantorNote
        : null,
      kind === "return_full" ? O.returns.noHold : null,
    ] as (string | null)[]
  ).filter((x): x is string => x !== null);
  return (
    <>
      <BeforeAfter
        beforeTitle={O.page.before}
        afterTitle={O.page.after}
        before={<Side summary={p.before} rows={p.beforeRows} />}
        after={
          kind === "return_full" ? (
            <div className="flex flex-col gap-xs">
              <p className="text-body">
                {O.returns.annulled(formatRub(BigInt(p.debtDecreaseKop)))}
              </p>
              <p className="text-small text-mute">{O.returns.refund}</p>
              <p className="text-heading tabular">{formatRub(BigInt(p.refundKop ?? 0))}</p>
            </div>
          ) : kind === "early_payoff" ? (
            <div className="flex flex-col gap-xs">
              <p className="text-small text-mute">{O.earlyPayoff.toPay}</p>
              <p className="text-heading tabular">{formatRub(BigInt(p.payKop ?? 0))}</p>
              <p className="text-small text-mute">{O.summary.none}</p>
            </div>
          ) : (
            <Side summary={p.after} rows={p.afterRows} highlight />
          )
        }
      />
      <Verdict note={notes.join(". ") || undefined}>{verdict}</Verdict>
    </>
  );
}

type Row = OperationPreview["afterRows"][number];

function Side({
  summary,
  rows,
  highlight = false,
}: {
  summary: OperationPreview["before"];
  rows: Row[];
  highlight?: boolean;
}) {
  const S = O.summary;
  const line =
    summary.count === 0 || summary.regularKop === null || summary.lastDue === null
      ? S.none
      : S.line(summary.count, formatRub(BigInt(summary.regularKop)), formatDate(summary.lastDue));
  return (
    <div className="flex flex-col gap-sm">
      <p className="text-body tabular">{line}</p>
      <ol className="flex flex-col text-small tabular">
        {rows.map((r) => {
          const parts = [
            r.paidKop > 0 ? S.paidPart(formatRub(BigInt(r.paidKop))) : null,
            r.waivedKop > 0 ? S.waivedPart(formatRub(BigInt(r.waivedKop))) : null,
            highlight && r.fresh ? S.fresh : null,
          ].filter(Boolean);
          return (
            <li
              key={r.seq}
              className={`flex justify-between gap-md border-b border-hairline py-xxs last:border-b-0 ${
                highlight && r.changed ? "text-ink" : "text-mute"
              }`}
            >
              <span>{formatDate(r.dueDate)}</span>
              <span className="text-right">
                {formatRub(BigInt(r.amountKop))}
                {parts.length > 0 ? (
                  <span className="block text-caption">{parts.join(" · ")}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function MoneyField({
  label,
  hint,
  value,
  onChange,
  invalid,
  quick,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
  quick?: { label: string; onClick: () => void };
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-xs">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        className="tabular"
        value={value}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-hint`} className="text-small text-mute">
        {hint}
      </p>
      {quick ? (
        <Button
          type="button"
          variant="soft"
          size="sm"
          className="self-start"
          onClick={quick.onClick}
        >
          {quick.label}
        </Button>
      ) : null}
    </div>
  );
}

/** После операции: итог, SMS клиенту, лист для печати, к договору. */
function Done({
  card,
  done,
  back,
  kind,
}: {
  card: ContractCard;
  done: OperationApplied;
  back: React.ReactNode;
  kind: OperationKind;
}) {
  const [docError, setDocError] = useState<unknown>(null);
  const r = done.result;
  const V = O.verdict;
  const verdict =
    kind === "return_full"
      ? O.history.return_full(formatRub(BigInt(r.refundKop ?? 0)))
      : r.amountKop > 0
        ? V.decreased(formatRub(BigInt(r.amountKop)))
        : kind === "early_payoff"
          ? O.history.early_payoff(null)
          : V.same(formatRub(BigInt(r.remainingKop)));
  return (
    <div className="flex max-w-form flex-col gap-xl">
      {back}
      <h1 className="text-title">{O.page.done}</h1>
      <Verdict note={r.noticeSent ? O.page.noticeSent : O.page.noticeNotSent}>{verdict}</Verdict>
      <div className="flex flex-wrap gap-sm">
        {r.documentId ? (
          <Button
            onClick={() => {
              setDocError(null);
              openDocument(card.id, r.documentId as string).catch(setDocError);
            }}
          >
            <FileText aria-hidden="true" />
            {O.page.printSheet}
          </Button>
        ) : null}
        <Link
          to="/contracts/$contractId"
          params={{ contractId: card.id }}
          className={buttonVariants({ variant: r.documentId ? "outline" : "primary" })}
        >
          {O.page.toContract}
        </Link>
      </div>
      {docError ? (
        <FormAlert>
          {docError instanceof ApiFailure ? docError.message : t.common.somethingWrongRetry}
        </FormAlert>
      ) : null}
    </div>
  );
}
