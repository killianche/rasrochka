// «Проверьте» в «Сегодня» владельца (D-092, цикл 13): похожий приём (тот же
// договор, сумма и бизнес-день) и приём без сети, который сервер не принял.
// В строке — одна кнопка «Проверить»; решение — в окне, всегда с причиной:
// «Разные платежи» (в журнал договора) или «Ошибка — сторно» (обычное сторно с
// причиной «дубль»); по непринятому — «Разобрался» и что сделали с деньгами.
import { formatRub } from "@rasrochka/core";
import { LISTS, PAYMENTS } from "@rasrochka/rules";
import { formatTime, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import {
  resolveRejection,
  resolveSimilar,
  reverseContractPayment,
  type TodayCheck,
} from "@/api/adapter";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Radio, Textarea } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "@/features/payments/invalidate";
import { moneyErrorText, retryLabel } from "@/features/payments/money-error";
import { Block } from "./block";

const C = t.today.checks;
const who = (side: { by: string | null; at: string; offline: boolean }) =>
  [C.who(side.by ?? C.unknownStaff, formatTime(new Date(side.at))), side.offline ? C.offline : null]
    .filter(Boolean)
    .join(" · ");
const why = (code: string | null): string => C.why[code ?? "other"] ?? C.why.other ?? "";
const clientOf = (c: TodayCheck) =>
  c.client ? `${c.client.firstName} ${c.client.lastName.slice(0, 1)}.` : null;

export function ChecksBlock({ checks }: { checks: TodayCheck[] }) {
  const [open, setOpen] = useState<TodayCheck | null>(null);
  if (checks.length === 0) return null;
  return (
    <>
      <Block title={C.title} count={checks.length} hint={C.hint} limit={LISTS.previewRows}>
        {checks.map((c) => {
          const amount = formatRub(BigInt(c.amountKop));
          return (
            <li
              key={`${c.kind}-${c.id}`}
              className="flex items-center gap-md border-b border-hairline px-lg py-md last:border-b-0"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-xxs">
                <span className="flex flex-wrap items-center gap-sm">
                  {c.contractId ? (
                    <Link
                      to="/contracts/$contractId"
                      params={{ contractId: c.contractId }}
                      className="text-body-strong underline-offset-4 hover:underline"
                    >
                      {[clientOf(c), c.number].filter(Boolean).join(" · ")}
                    </Link>
                  ) : (
                    <span className="text-body-strong">{C.rejectedTitleNoContract}</span>
                  )}
                  <StatusPill
                    kind="installment"
                    status="overdue"
                    label={
                      c.kind === "similar"
                        ? C.similarLine(amount)
                        : C.rejectedLine(amount, why(c.code))
                    }
                  />
                </span>
                <span className="text-small text-mute tabular">
                  {[c.first ? who(c.first) : null, who(c.second)].filter(Boolean).join(C.and)}
                </span>
              </div>
              <Button variant="soft" size="sm" onClick={() => setOpen(c)}>
                {C.open}
              </Button>
            </li>
          );
        })}
      </Block>
      {open ? <CheckDialog check={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function CheckDialog({ check, onClose }: { check: TodayCheck; onClose: () => void }) {
  const queryClient = useQueryClient();
  const id = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const similar = check.kind === "similar";
  const [decision, setDecision] = useState<"different" | "duplicate">("different");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const needsNote = !similar || decision === "different";
  const missing = needsNote && note.trim() === "";
  const save = useMutation({
    mutationFn: () =>
      !similar
        ? resolveRejection(check.id, note.trim())
        : decision === "different"
          ? resolveSimilar(check.id, note.trim())
          : reverseContractPayment(check.id, "duplicate", note.trim() || null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["today"] });
      if (check.contractId) invalidateMoney(queryClient, check.contractId);
      onClose();
    },
  });
  const title = similar
    ? C.similarTitle(check.number ?? "")
    : check.number
      ? C.rejectedTitle(check.number)
      : C.rejectedTitleNoContract;
  return (
    <ModalDialog title={title} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (missing) {
              noteRef.current?.focus();
              return;
            }
            save.mutate();
          }}
        >
          <dl className="flex flex-col gap-xs text-body tabular">
            <div className="flex flex-wrap gap-x-sm">
              <dt className="text-mute">{clientOf(check)}</dt>
              <dd className="text-body-strong">{formatRub(BigInt(check.amountKop))}</dd>
            </div>
            {check.first ? (
              <div className="flex flex-wrap gap-x-sm">
                <dt className="text-mute">{C.first}</dt>
                <dd>{who(check.first)}</dd>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-x-sm">
              <dt className="text-mute">{similar ? C.second : t.payments.accept.title}</dt>
              <dd>{who(check.second)}</dd>
            </div>
          </dl>
          {similar ? (
            <fieldset className="flex flex-col gap-xs">
              <legend className="mb-xs text-body-strong">{C.decision}</legend>
              {(["different", "duplicate"] as const).map((d) => (
                <label key={d} className="flex min-h-touch cursor-pointer items-center gap-sm">
                  <Radio
                    name={`${id}-decision`}
                    value={d}
                    checked={decision === d}
                    onChange={() => setDecision(d)}
                    className="accent-brand"
                  />
                  {C[d]}
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="text-small text-mute">
              {C.rejectedLead} {why(check.code)}.
            </p>
          )}
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-note`}>
              {similar
                ? decision === "different"
                  ? C.differentNote
                  : t.payments.reverse.reasonText
                : C.rejectedNote}
            </Label>
            <Textarea
              id={`${id}-note`}
              ref={noteRef}
              maxLength={PAYMENTS.reasonMax}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={tried && missing ? true : undefined}
            />
            {tried && missing ? <FormAlert>{C.noteRequired}</FormAlert> : null}
          </div>
          {save.error ? <FormAlert>{moneyErrorText(save.error, "reverse")}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              variant={similar && decision === "duplicate" ? "danger" : "primary"}
              disabled={save.isPending}
            >
              {save.isPending ? <Spinner /> : null}
              {retryLabel(save.error, similar ? C.save : C.resolve)}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
