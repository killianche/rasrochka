// «Принять платёж» (08 §4.2, D-076): сумма — очередной платёж (можно больше,
// не больше остатка), способ — наличные по умолчанию, одна главная кнопка
// «Принять 7 100 ₽» → «Принято. Чек отправлен клиенту». Ключ повтора — один на
// открытое окно: повторное нажатие или повтор после обрыва не создаст второй
// платёж. Разнесение считает сервер ядром.
import { formatRub } from "@rasrochka/core";
import { PAYMENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import { acceptContractPayment, contractKey, type PaymentResult } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { moneyText, parseMoneyKop } from "./money";

const A = t.payments.accept;

export interface AcceptTarget {
  contractId: string;
  number: string;
  clientName: string;
  /** Очередной платёж (или просрочка) — сумма по умолчанию. */
  dueKop: number;
  remainingKop: number;
}

/** После приёма: «Сегодня», договор, список и касса — заново с сервера. */
export function invalidateMoney(
  queryClient: ReturnType<typeof useQueryClient>,
  contractId: string,
) {
  for (const key of [["today"], ["cash"], ["contracts"], ["payments", contractId]]) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
  void queryClient.invalidateQueries({ queryKey: contractKey(contractId) });
}

export function AcceptDialog({ target, onClose }: { target: AcceptTarget; onClose: () => void }) {
  const queryClient = useQueryClient();
  const amountId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const [key] = useState(() => crypto.randomUUID());
  const initial = Math.min(target.dueKop || target.remainingKop, target.remainingKop);
  const [text, setText] = useState(moneyText(initial));
  const [method, setMethod] = useState<string>(PAYMENTS.defaultMethod);
  const [tried, setTried] = useState(false);
  const amount = parseMoneyKop(text);
  const amountError =
    amount === null
      ? A.amountRequired
      : amount > target.remainingKop
        ? A.amountTooBig(formatRub(BigInt(target.remainingKop)))
        : null;
  const accept = useMutation({
    mutationFn: () =>
      acceptContractPayment(target.contractId, key, { amountKop: amount ?? 0, method }),
    onSuccess: () => invalidateMoney(queryClient, target.contractId),
    onError: () => amountRef.current?.focus(),
  });

  if (accept.data) return <Done result={accept.data} onClose={onClose} />;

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
            accept.mutate();
          }}
        >
          <div className="flex flex-col gap-xxs">
            <p className="text-body-strong">
              {target.clientName} · <span className="tabular">{target.number}</span>
            </p>
            <p className="text-small text-mute tabular">
              {[
                A.next(formatRub(BigInt(target.dueKop))),
                A.left(formatRub(BigInt(target.remainingKop))),
              ].join(" · ")}
            </p>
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
              className="tabular"
            />
            <p id={`${amountId}-hint`} className="text-small text-mute">
              {A.amountHint(formatRub(BigInt(target.remainingKop)))}
            </p>
            {tried && amountError ? <FormAlert>{amountError}</FormAlert> : null}
          </div>
          <fieldset className="flex flex-col gap-xs">
            <legend className="mb-xs text-body-strong">{A.method}</legend>
            <div className="flex flex-wrap gap-sm">
              {PAYMENTS.methods.map((m) => (
                <label
                  key={m}
                  className="flex min-h-touch cursor-pointer items-center gap-sm rounded-md border border-field-edge px-lg has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-soft-ink"
                >
                  <input
                    type="radio"
                    name={`${amountId}-method`}
                    value={m}
                    checked={method === m}
                    onChange={() => setMethod(m)}
                    className="accent-brand"
                  />
                  {t.payments.method[m]}
                </label>
              ))}
            </div>
          </fieldset>
          {accept.error ? (
            <FormAlert>
              {accept.error instanceof ApiFailure
                ? accept.error.message
                : t.common.somethingWrongRetry}
            </FormAlert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-sm">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={accept.isPending}>
              {accept.isPending ? <Spinner /> : null}
              {accept.isPending ? A.sending : A.submit(formatRub(BigInt(amount ?? 0)))}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

function Done({ result, onClose }: { result: PaymentResult; onClose: () => void }) {
  return (
    <ModalDialog title={A.doneTitle} onClose={onClose}>
      {() => (
        <div className="flex flex-col gap-lg" role="status">
          <p className="flex items-center gap-sm text-body">
            <CircleCheck className="size-icon-md text-brand" aria-hidden="true" />
            {result.receiptSent ? A.doneReceipt : A.doneNoPhone}
          </p>
          <p className="text-title tabular">{formatRub(BigInt(result.payment.amountKop))}</p>
          <p className="text-body text-mute tabular">
            {result.completed
              ? A.doneCompleted
              : A.doneLeft(formatRub(BigInt(result.remainingKop)))}
          </p>
          <Button autoFocus onClick={onClose}>
            {A.done}
          </Button>
        </div>
      )}
    </ModalDialog>
  );
}
