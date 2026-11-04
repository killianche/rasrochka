// «Сторно» с обязательной причиной (04 §6.2, D-076): причина из списка
// правил, для «другое» — текст. Платёж не удаляется, остаётся в журнале.
// «Не нашёл оплату» («я оплатил», 08 §4.3) — то же окно с текстом для клиента.
import { formatRub } from "@rasrochka/core";
import { PAYMENTS } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import {
  decideClaim,
  type Payment,
  type ReverseReason,
  reverseContractPayment,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "./invalidate";

const R = t.payments.reverse;
const textareaClass =
  "min-h-reason rounded-md border border-field-edge bg-canvas p-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand aria-invalid:border-danger";

const failureText = (error: unknown) =>
  error instanceof ApiFailure ? error.message : t.common.somethingWrongRetry;

export function ReverseDialog({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const queryClient = useQueryClient();
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState<ReverseReason>(PAYMENTS.reverse.reasons[0]);
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const needsText = PAYMENTS.reverse.textRequiredFor.includes(reason);
  const missing = needsText && text.trim() === "";
  const amount = formatRub(BigInt(payment.amountKop));
  const reverse = useMutation({
    mutationFn: () => reverseContractPayment(payment.id, reason, text.trim() || null),
    onSuccess: () => invalidateMoney(queryClient, payment.contractId),
  });

  if (reverse.data) {
    return (
      <ModalDialog title={R.open} onClose={onClose}>
        {() => (
          <div className="flex flex-col gap-lg" role="status">
            <p className="text-body tabular">
              {R.done(formatRub(BigInt(reverse.data.remainingKop)))}
            </p>
            <Button autoFocus onClick={onClose}>
              {t.payments.accept.done}
            </Button>
          </div>
        )}
      </ModalDialog>
    );
  }

  return (
    <ModalDialog title={R.title(amount, formatDate(payment.paidOn))} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (missing) {
              textRef.current?.focus();
              return;
            }
            reverse.mutate();
          }}
        >
          <p className="text-small text-mute">{R.lead}</p>
          <fieldset className="flex flex-col gap-xs">
            <legend className="mb-xs text-body-strong">{R.reason}</legend>
            {PAYMENTS.reverse.reasons.map((r) => (
              <label
                key={r}
                className="flex min-h-touch cursor-pointer items-center gap-sm text-body"
              >
                <input
                  type="radio"
                  name={`${id}-reason`}
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-brand"
                />
                {R.reasons[r]}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-text`}>{R.reasonText}</Label>
            <textarea
              id={`${id}-text`}
              ref={textRef}
              rows={3}
              maxLength={PAYMENTS.reasonMax}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={tried && missing ? true : undefined}
              className={textareaClass}
            />
            {tried && missing ? <FormAlert>{R.reasonTextRequired}</FormAlert> : null}
          </div>
          {reverse.error ? <FormAlert>{failureText(reverse.error)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {R.cancel}
            </Button>
            <Button type="submit" variant="danger" disabled={reverse.isPending}>
              {reverse.isPending ? <Spinner /> : null}
              {reverse.isPending ? R.sending : R.submit(amount)}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

const C = t.payments.claim;

/** «Оплату не нашли»: что сказать клиенту — обязательно. */
export function RejectClaimDialog({
  paymentId,
  contractId,
  onClose,
}: {
  paymentId: string;
  contractId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const reject = useMutation({
    mutationFn: () => decideClaim(paymentId, "reject", text.trim()),
    onSuccess: () => {
      invalidateMoney(queryClient, contractId);
      onClose();
    },
  });
  const missing = text.trim() === "";
  return (
    <ModalDialog title={C.rejectTitle} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (missing) {
              ref.current?.focus();
              return;
            }
            reject.mutate();
          }}
        >
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-text`}>{C.rejectReason}</Label>
            <textarea
              id={`${id}-text`}
              ref={ref}
              rows={3}
              maxLength={PAYMENTS.reasonMax}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={tried && missing ? true : undefined}
              className={textareaClass}
            />
            {tried && missing ? <FormAlert>{C.rejectReasonRequired}</FormAlert> : null}
          </div>
          {reject.error ? <FormAlert>{failureText(reject.error)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="danger" disabled={reject.isPending}>
              {reject.isPending ? <Spinner /> : null}
              {C.rejectSubmit}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
