// «Просят отсрочку» (E1.10, D-085; 08 §4.5): покупатель сам написал, что ему
// трудно. Строка — кто, сколько ждёт (дольше HARDSHIP.silence.storeWarnDays —
// красным), просрочка, сколько раз уже переносили, объяснение. «Дать отсрочку» —
// экран E1.9 (заявление закроется вместе с отсрочкой), «Отказать» — с причиной,
// которую увидит покупатель. Суммы и счётчики — с сервера.
import { formatRub } from "@rasrochka/core";
import { HARDSHIP, HARDSHIP_DECLINE_REASONS, hardshipNeedsText } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { declineHardship, hardshipQueryOptions, type OrgHardshipItem } from "@/api/adapter";
import { ClientMark } from "@/components/client-mark";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Textarea } from "@/components/ui/field";
import { CalendarClock } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "@/features/payments/invalidate";
import { moneyErrorText, retryLabel } from "@/features/payments/money-error";
import { Block } from "./block";

const H = t.hardship.org;

/** Блок в «Сегодня»: только тем, у кого «hardship.decide», и только если есть заявления. */
export function HardshipBlock({ canRestructure }: { canRestructure: boolean }) {
  const list = useQuery({ ...hardshipQueryOptions(), refetchInterval: 60_000 });
  const data = list.data;
  // Сбой загрузки не прячет заявления молча (ревью цикла 8): строка и «Повторить».
  if (data === undefined && list.isError) {
    return (
      <Block title={H.blockTitle}>
        <li className="flex flex-col gap-sm px-lg py-md">
          <FormAlert live={false}>{moneyErrorText(list.error)}</FormAlert>
          <Button variant="soft" className="self-start" onClick={() => void list.refetch()}>
            {t.common.retry}
          </Button>
        </li>
      </Block>
    );
  }
  if (data === undefined || data.count === 0) return null;
  return (
    <Block
      title={H.blockTitle}
      count={data.count}
      hint={
        data.overdueKop > 0
          ? `${H.blockHint} ${H.blockSum(formatRub(BigInt(data.overdueKop)))}`
          : H.blockHint
      }
    >
      {data.items.map((r) => (
        <HardshipRow key={r.id} item={r} canRestructure={canRestructure} />
      ))}
    </Block>
  );
}

export function HardshipRow({
  item,
  canRestructure,
}: {
  item: OrgHardshipItem;
  canRestructure: boolean;
}) {
  const [declining, setDeclining] = useState(false);
  const message = item.messageErased ? H.messageErased : item.message;
  return (
    <li className="flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: item.contractId }}
        className="flex min-w-0 flex-col gap-xxs"
      >
        <span className="flex items-center gap-sm">
          <span className="text-body-strong">{item.clientName}</span>
          <ClientMark mark={item.clientMark} size="sm" interactive={false} />
        </span>
        <span className="text-small tabular">
          <span className={item.late ? "text-danger-ink" : "text-mute"}>
            {H.waiting(item.waitingDays)}
          </span>
          <span className="text-mute">
            {` · ${[
              item.overdueKop > 0 ? formatRub(BigInt(item.overdueKop)) : H.noOverdue,
              H.restructures(item.restructures),
              item.number,
            ].join(" · ")}`}
          </span>
        </span>
        {/* Просрочка — пилюлей, как в очереди (цикл 13): цвет + знак + слово. */}
        {item.overdueKop > 0 ? (
          <span className="flex">
            <StatusPill
              kind="installment"
              status="overdue"
              label={t.today.overduePill(item.overdueDays)}
            />
          </span>
        ) : null}
        <span className="text-small">{t.hardship.buyerReasons[item.reasonCode]}</span>
        {message ? <span className="text-small text-mute">«{message}»</span> : null}
      </Link>
      <div className="flex flex-wrap gap-sm">
        {canRestructure ? (
          <Link
            to="/contracts/$contractId/change/$screen"
            params={{ contractId: item.contractId, screen: "restructure" }}
            className={buttonVariants()}
          >
            <CalendarClock className="size-icon-md" aria-hidden="true" />
            {H.grant}
          </Link>
        ) : null}
        {/* Одна главная — «Дать отсрочку»; отказ — тихой ссылкой (цикл 13). */}
        <Button variant="link" className="min-h-touch" onClick={() => setDeclining(true)}>
          {H.decline}
        </Button>
      </div>
      {declining ? (
        <DeclineHardshipDialog
          requestId={item.id}
          contractId={item.contractId}
          onClose={() => setDeclining(false)}
        />
      ) : null}
    </li>
  );
}

type DeclineCode = (typeof HARDSHIP_DECLINE_REASONS)[number];

/** «Отказать в отсрочке»: причина из правил, для «другое» — пояснение. */
export function DeclineHardshipDialog({
  requestId,
  contractId,
  onClose,
}: {
  requestId: string;
  contractId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [key] = useState(() => crypto.randomUUID());
  const [code, setCode] = useState<DeclineCode>(HARDSHIP_DECLINE_REASONS[0]);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const missing = hardshipNeedsText(code) && note.trim() === "";
  const decline = useMutation({
    mutationFn: () =>
      declineHardship(requestId, key, { decisionCode: code, note: note.trim() || null }),
  });
  // Списки — заново после закрытия окна: иначе строка с окном исчезала сразу и
  // «Покупатель увидит ответ» не было видно (ревью цикла 8).
  const close = () => {
    if (decline.data) {
      void queryClient.invalidateQueries({ queryKey: ["hardship"] });
      invalidateMoney(queryClient, contractId);
    }
    onClose();
  };
  if (decline.data) {
    return (
      <ModalDialog title={H.declineTitle} onClose={close}>
        {() => (
          <div className="flex flex-col gap-lg" role="status">
            <p className="text-body">{H.declined}</p>
            <Button autoFocus onClick={close}>
              {t.payments.accept.done}
            </Button>
          </div>
        )}
      </ModalDialog>
    );
  }
  return (
    <ModalDialog title={H.declineTitle} onClose={onClose}>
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
            decline.mutate();
          }}
        >
          <ChoiceChips
            legend={H.declineReason}
            value={code}
            onChange={setCode}
            options={HARDSHIP_DECLINE_REASONS.map((r) => ({
              value: r,
              label: t.hardship.decision[r],
            }))}
          />
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-note`}>{H.declineText}</Label>
            <Textarea
              id={`${id}-note`}
              ref={textRef}
              maxLength={HARDSHIP.declineTextMax}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={tried && missing ? true : undefined}
            />
            {tried && missing ? <FormAlert>{H.errors.reason}</FormAlert> : null}
          </div>
          {decline.error ? <FormAlert>{moneyErrorText(decline.error)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.payments.reverse.cancel}
            </Button>
            <Button type="submit" variant="danger" disabled={decline.isPending}>
              {decline.isPending ? <Spinner /> : null}
              {retryLabel(decline.error, H.declineConfirm)}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
