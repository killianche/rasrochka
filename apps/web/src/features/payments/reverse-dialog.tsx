// «Сторно» с обязательной причиной (04 §6.2, D-076): причина из списка
// правил, для «другое» — текст. Платёж не удаляется, остаётся в журнале.
import { formatRub } from "@rasrochka/core";
import { PAYMENTS } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { type Payment, type ReverseReason, reverseContractPayment } from "@/api/adapter";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Radio, Textarea } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "./invalidate";
import { moneyErrorText, retryLabel } from "./money-error";

const R = t.payments.reverse;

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
          {/* Онлайн-платёж (D-135): сторно — только в учёте, деньги возвращает владелец в ЮKassa. */}
          {payment.method === "online" ? (
            <p className="text-small text-warning-ink">{t.onlinePay.reverseHint}</p>
          ) : null}
          <fieldset className="flex flex-col gap-xs">
            <legend className="mb-xs text-body-strong">{R.reason}</legend>
            {PAYMENTS.reverse.reasons.map((r) => (
              <label
                key={r}
                className="flex min-h-touch cursor-pointer items-center gap-sm text-body"
              >
                <Radio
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
            <Textarea
              id={`${id}-text`}
              ref={textRef}
              maxLength={PAYMENTS.reasonMax}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={tried && missing ? true : undefined}
            />
            {tried && missing ? <FormAlert>{R.reasonTextRequired}</FormAlert> : null}
          </div>
          {reverse.error ? <FormAlert>{moneyErrorText(reverse.error, "reverse")}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {R.cancel}
            </Button>
            <Button type="submit" variant="danger" disabled={reverse.isPending}>
              {reverse.isPending ? <Spinner /> : null}
              {reverse.isPending ? R.sending : retryLabel(reverse.error, R.submit(amount))}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
