// «Принять платёж» (08 §4.2, D-076): сумма — очередной платёж (можно больше,
// не больше остатка), способ — наличные по умолчанию, одна главная кнопка
// «Принять 7 100 ₽» → «Принято. Чек отправлен клиенту». Ключ повтора — один на
// открытое окно: повторное нажатие или повтор после обрыва не создаст второй
// платёж. Разнесение считает сервер ядром.
import { formatRub } from "@rasrochka/core";
import { acceptDefaultKop, PAYMENTS, unusualPaymentTimes, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { acceptContractPayment, type PaymentResult } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input, Radio } from "@/components/ui/field";
import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { SuccessScreen } from "@/components/ui/success-screen";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "./invalidate";
import { moneyText, parseMoneyKop } from "./money";
import { moneyErrorText, retryLabel } from "./money-error";

const A = t.payments.accept;

export interface AcceptTarget {
  contractId: string;
  number: string;
  clientName: string;
  /** Товар договора одной строкой — различать однофамильцев (5б «Сейфа»). */
  goods?: string | null;
  /** Очередной платёж (или просрочка) — сумма по умолчанию. */
  dueKop: number;
  remainingKop: number;
}

/** Знак способа на плитке (тот же, что у платежа в карточке договора). */
const METHOD_ICON = {
  cash: Banknote,
  card_transfer: Smartphone,
  bank_transfer: Landmark,
  terminal: CreditCard,
} as const;

export function AcceptDialog({ target, onClose }: { target: AcceptTarget; onClose: () => void }) {
  const queryClient = useQueryClient();
  const amountId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const [key] = useState(() => crypto.randomUUID());
  const initial = acceptDefaultKop(target.dueKop, target.remainingKop);
  const [text, setText] = useState(moneyText(initial));
  const [method, setMethod] = useState<string>(PAYMENTS.defaultMethod);
  const [tried, setTried] = useState(false);
  // Необычная сумма (цикл 13): сначала «Проверьте сумму», второе нажатие — «Да, принять».
  const [checking, setChecking] = useState<number | null>(null);
  const amount = parseMoneyKop(text);
  const times = amount === null ? null : unusualPaymentTimes(amount, target.dueKop);
  const amountError =
    amount === null
      ? A.amountRequired
      : amount > target.remainingKop
        ? A.amountTooBig(formatRub(BigInt(target.remainingKop)))
        : null;
  const confirmed = checking !== null && checking === amount;
  const accept = useMutation({
    mutationFn: () =>
      acceptContractPayment(target.contractId, key, {
        amountKop: amount ?? 0,
        method,
        ...(confirmed ? { confirmUnusual: true } : {}),
      }),
    onSuccess: () => invalidateMoney(queryClient, target.contractId),
    onError: (error) => {
      // Сервер счёл сумму необычной (график изменился, пока окно было открыто).
      if (error instanceof ApiFailure && error.code === "payment.unusual_amount")
        setChecking(amount);
      amountRef.current?.focus();
    },
  });

  if (accept.data)
    return <Done result={accept.data} contractId={target.contractId} onClose={onClose} />;

  return (
    <ModalDialog title={A.title} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (amountError !== null) {
              amountRef.current?.focus();
              return;
            }
            if (times !== null && !confirmed) {
              setChecking(amount);
              return;
            }
            accept.mutate();
          }}
        >
          {/* Редизайн 10.11.2026 (§5.1 «Принять платёж»): клиент аватаром, номер тихо,
              очередной платёж и остаток — двумя фактами; сумма крупно; способ — плитками. */}
          <div className="flex items-center gap-md">
            <Avatar name={target.clientName} />
            <div className="flex min-w-0 flex-col">
              <p className="text-body-strong wrap-break-word">{target.clientName}</p>
              {target.goods ? <p className="truncate text-small text-ink">{target.goods}</p> : null}
              <p className="flex flex-wrap gap-x-md text-small text-mute">
                <span>{target.number}</span>
                <span>{A.next(formatRub(BigInt(target.dueKop)))}</span>
                <span>{A.left(formatRub(BigInt(target.remainingKop)))}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-xs">
            <Label htmlFor={amountId}>{A.amount}</Label>
            <Input
              id={amountId}
              ref={amountRef}
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={tried && amountError !== null ? true : undefined}
              aria-describedby={`${amountId}-hint`}
              className="h-auto py-sm text-title tabular"
            />
            <p id={`${amountId}-hint`} className="text-small text-mute">
              {A.amountHint(formatRub(BigInt(target.remainingKop)))}
            </p>
            {/* Быстрые суммы (08 §2.2): очередной платёж и весь остаток. */}
            <div className="flex flex-wrap gap-sm">
              {[
                ...(target.dueKop > 0 && target.dueKop < target.remainingKop
                  ? [{ kop: target.dueKop, label: A.quickDue(formatRub(BigInt(target.dueKop))) }]
                  : []),
                {
                  kop: target.remainingKop,
                  label: A.quickAll(formatRub(BigInt(target.remainingKop))),
                },
              ].map((q) => (
                <Button
                  key={q.label}
                  type="button"
                  variant="soft"
                  size="sm"
                  aria-pressed={amount === q.kop}
                  onClick={() => setText(moneyText(q.kop))}
                >
                  {q.label}
                </Button>
              ))}
            </div>
            {tried && amountError ? <FormAlert>{amountError}</FormAlert> : null}
          </div>
          <fieldset className="flex flex-col gap-xs">
            <legend className="mb-xs text-body-strong">{A.method}</legend>
            <div className="grid grid-cols-2 gap-sm sm:grid-cols-4">
              {PAYMENTS.methods.map((m) => {
                const Glyph = METHOD_ICON[m as keyof typeof METHOD_ICON] ?? Wallet;
                const short = t.payments.methodShort[m as keyof typeof t.payments.methodShort];
                const full = t.payments.method[m];
                return (
                  <label
                    key={m}
                    title={full}
                    className="flex min-h-touch cursor-pointer flex-col items-start gap-xs rounded-lg bg-surface-2 p-md text-small-strong text-ink has-checked:bg-brand-soft has-checked:text-brand-soft-ink has-focus-visible:ring-2 has-focus-visible:ring-brand"
                  >
                    <Radio
                      name={`${amountId}-method`}
                      value={m}
                      checked={method === m}
                      onChange={() => setMethod(m)}
                      className="sr-only"
                    />
                    <Glyph className="size-icon-md" aria-hidden="true" />
                    {short && short !== full ? (
                      <>
                        <span aria-hidden="true">{short}</span>
                        <span className="sr-only">{full}</span>
                      </>
                    ) : (
                      full
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
          {confirmed && times !== null ? (
            <FormAlert>
              {A.unusual(formatRub(BigInt(amount ?? 0)), times, formatRub(BigInt(target.dueKop)))}
            </FormAlert>
          ) : null}
          {accept.error &&
          !(
            accept.error instanceof ApiFailure && accept.error.code === "payment.unusual_amount"
          ) ? (
            <FormAlert>{moneyErrorText(accept.error)}</FormAlert>
          ) : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            {confirmed ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setChecking(null);
                  amountRef.current?.focus();
                  amountRef.current?.select();
                }}
              >
                {A.fixAmount}
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={onClose}>
                {t.common.cancel}
              </Button>
            )}
            <Button
              type="submit"
              disabled={accept.isPending}
              className="h-auto min-h-touch max-w-full shrink whitespace-normal"
            >
              {accept.isPending ? <Spinner /> : null}
              {accept.isPending
                ? A.sending
                : confirmed
                  ? A.unusualConfirm(formatRub(BigInt(amount ?? 0)))
                  : retryLabel(accept.error, A.submit(formatRub(BigInt(amount ?? 0))))}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

/**
 * Платёж принят (цикл 12, А-6): экран успеха — чек (договор оплачен — ключ),
 * «Платёж принят», сумма и остаток одной строкой, что с чеком — тихо; одна
 * кнопка «Готово».
 */
function Done({
  result,
  contractId,
  onClose,
}: {
  result: PaymentResult;
  contractId: string;
  onClose: () => void;
}) {
  const receipt =
    result.receipt === "sent"
      ? A.doneReceipt
      : result.receipt === "sending"
        ? A.doneReceiptSending
        : result.receipt === "failed"
          ? A.doneReceiptFailed
          : A.doneNoPhone;
  return (
    <ModalDialog title={A.doneTitle} hideTitle onClose={onClose}>
      {() => (
        <SuccessScreen
          art={result.completed ? "gift" : "receipt"}
          title={A.doneHeading}
          text={
            <>
              <span className="block text-body-strong text-ink tabular">
                {A.doneLine(
                  formatRub(BigInt(result.payment.amountKop)),
                  result.completed
                    ? A.doneCompleted
                    : A.doneLeft(formatRub(BigInt(result.remainingKop))),
                )}
              </span>
              <span className="mt-xs block text-small">{receipt}</span>
              {/* 5б «Сейфа»: ошибку видно сразу — в договор, где платёж отменяют с причиной. */}
              <Link
                to={webPath("contract")}
                params={{ contractId }}
                onClick={onClose}
                className="mt-sm inline-flex min-h-touch items-center rounded-md text-small-strong text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
              >
                {A.doneFix}
              </Link>
            </>
          }
          doneLabel={A.done}
          onDone={onClose}
        />
      )}
    </ModalDialog>
  );
}
