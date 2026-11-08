// Карточка договора (E1.10, D-085): открытое заявление «трудно платить» —
// «Дать отсрочку» (экран E1.9) и «Отказать»; «Отметка просрочки» —
// «трудности / форс-мажор / злостная» с причиной: вид — по правам роли
// (DELINQUENCY.action), с какого дня — DELINQUENCY.minOverdueDays, «злостная» —
// не при открытом заявлении; снять — тот, кто может поставить текущую.
import {
  DELINQUENCY,
  DELINQUENCY_MARKS,
  type DelinquencyMark,
  delinquencyAllowed,
  HARDSHIP,
} from "@rasrochka/rules";
import { formatDate, formatDateTime, nameOrPhone, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { type ContractCard, setDelinquency } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Textarea } from "@/components/ui/field";
import { CalendarClock } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { Tag } from "@/components/ui/tag";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "@/features/payments/invalidate";
import { retryLabel } from "@/features/payments/money-error";
import { DeclineHardshipDialog } from "@/features/today/hardship";

const H = t.hardship.org;
const D = t.hardship.delinquency;

/** Тон отметки: «злостная» — тревожный, остальные — спокойный. */
const MARK_TONE = {
  hardship: "warning",
  force_majeure: "warning",
  procrastinator: "danger",
} as const;

export function HardshipSection({ card }: { card: ContractCard }) {
  const canDecide = useCan("hardship.decide");
  const canRestructure = useCan("contracts.restructure");
  const [declining, setDeclining] = useState(false);
  const open = card.hardship.requests.find((r) => r.status === "open");
  if (open === undefined) return null;
  const message = open.messageErased ? H.messageErased : open.message;
  return (
    <section className="flex flex-col gap-sm rounded-lg bg-brand-soft p-xl">
      <h2 className="flex flex-wrap items-center gap-sm text-heading">
        {H.cardTitle}
        <Tag tone={open.waitingDays >= HARDSHIP.silence.storeWarnDays ? "danger" : "brand"}>
          {H.waiting(open.waitingDays)}
        </Tag>
      </h2>
      <p className="text-small text-mute">{H.cardFrom(formatDateTime(open.createdAt))}</p>
      <p className="text-body">{t.hardship.buyerReasons[open.reasonCode]}</p>
      {message ? <p className="text-body text-mute">«{message}»</p> : null}
      {canDecide ? (
        <div className="flex flex-wrap gap-sm pt-sm">
          {canRestructure ? (
            <Link
              to="/contracts/$contractId/change/$screen"
              params={{ contractId: card.id, screen: "restructure" }}
              className={buttonVariants()}
            >
              <CalendarClock className="size-icon-md" aria-hidden="true" />
              {H.grant}
            </Link>
          ) : null}
          <Button variant="ghost" onClick={() => setDeclining(true)}>
            {H.decline}
          </Button>
        </div>
      ) : null}
      {canDecide && canRestructure ? <p className="text-small text-mute">{H.grantHint}</p> : null}
      {declining ? (
        <DeclineHardshipDialog
          requestId={open.id}
          contractId={card.id}
          onClose={() => setDeclining(false)}
        />
      ) : null}
    </section>
  );
}

/** Права на отметку просрочки: поставить, заменить, снять (ревью цикла 8). */
export function useDelinquencyRights(card: ContractCard) {
  const canHardshipMark = useCan("contracts.markHardship");
  const canBadMark = useCan("contracts.markProcrastinator");
  const d = card.hardship.delinquency;
  const mayMark = (m: DelinquencyMark) =>
    DELINQUENCY.action[m] === "contracts.markProcrastinator" ? canBadMark : canHardshipMark;
  // Снять — тому, кто может поставить текущую, и на закрытом договоре тоже;
  // поставить или заменить — только если текущую он вправе снять (ревью цикла 8).
  const canClear = d.status !== "none" && mayMark(d.status);
  const canSet =
    card.status === "active" &&
    DELINQUENCY_MARKS.some(mayMark) &&
    (d.status === "none" || mayMark(d.status));
  return { canSet, canClear, mayMark };
}

export type DelinquencyEdit = "set" | "clear" | null;

/**
 * «Отметка просрочки» в шапке карточки — только когда она стоит (цикл 11, А-7):
 * поставить — редкое действие, оно в «Ещё» договора; заменить и снять — здесь,
 * рядом с самой отметкой. Окно открывает и пункт меню (editing снаружи).
 */
export function DelinquencySection({
  card,
  editing,
  onEdit,
}: {
  card: ContractCard;
  editing: DelinquencyEdit;
  onEdit: (mode: DelinquencyEdit) => void;
}) {
  const { canSet, canClear, mayMark } = useDelinquencyRights(card);
  const d = card.hardship.delinquency;
  const dialog = editing ? (
    <DelinquencyDialog card={card} mode={editing} mayMark={mayMark} onClose={() => onEdit(null)} />
  ) : null;
  if (d.status === "none") return dialog;
  return (
    <section className="flex flex-col gap-xs pt-xs">
      <h2 className="text-body-strong">{D.title}</h2>
      <Tag tone={MARK_TONE[d.status]} className="self-start">
        {D.status[d.status]}
      </Tag>
      {d.reason ? <p className="text-small">«{d.reason}»</p> : null}
      {d.setAt ? (
        <p className="text-small text-mute">
          {d.setByName
            ? D.setBy(nameOrPhone(d.setByName), formatDate(d.setAt))
            : formatDate(d.setAt)}
        </p>
      ) : null}
      {canSet || canClear ? (
        <div className="flex flex-wrap gap-sm pt-xs">
          {canSet ? (
            <Button variant="soft" onClick={() => onEdit("set")}>
              {D.set}
            </Button>
          ) : null}
          {canClear ? (
            <Button variant="ghost" onClick={() => onEdit("clear")}>
              {D.clear}
            </Button>
          ) : null}
        </div>
      ) : null}
      {dialog}
    </section>
  );
}

function DelinquencyDialog({
  card,
  mode,
  mayMark,
  onClose,
}: {
  card: ContractCard;
  mode: "set" | "clear";
  mayMark: (m: DelinquencyMark) => boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [key] = useState(() => crypto.randomUUID());
  const marks = DELINQUENCY_MARKS.filter(
    (m) => mayMark(m) && m !== card.hardship.delinquency.status,
  );
  const [mark, setMark] = useState<DelinquencyMark>(marks[0] ?? "hardship");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const days = card.hardship.overdueDays;
  const asking = card.hardship.requests.some((r) => r.status === "open");
  const blocked =
    mode === "set"
      ? days === 0
        ? D.noOverdue
        : !delinquencyAllowed(mark, days)
          ? D.tooEarly(DELINQUENCY.minOverdueDays[mark])
          : asking && DELINQUENCY.blockedByOpenHardship.includes(mark)
            ? D.blockedByHardship
            : null
      : null;
  const text = reason.trim();
  const short = text.length < DELINQUENCY.reason.min;
  const save = useMutation({
    mutationFn: () =>
      setDelinquency(card.id, key, { status: mode === "clear" ? "none" : mark, reason: text }),
    onSuccess: () => {
      invalidateMoney(queryClient, card.id);
      onClose();
    },
  });
  return (
    <ModalDialog title={mode === "clear" ? D.clear : D.set} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (blocked !== null) return;
            if (short) {
              textRef.current?.focus();
              return;
            }
            save.mutate();
          }}
        >
          {mode === "set" ? (
            <>
              <ChoiceChips
                legend={D.title}
                value={mark}
                onChange={setMark}
                options={marks.map((m) => ({ value: m, label: D.status[m] }))}
              />
              <p className="text-small text-mute">{D.meaning[mark]}</p>
              {blocked ? <FormAlert live={false}>{blocked}</FormAlert> : null}
            </>
          ) : null}
          <div className="flex flex-col gap-xs">
            <Label htmlFor={`${id}-reason`}>
              {mode === "clear" ? D.reasonClearLabel : D.reasonLabel}
            </Label>
            <Textarea
              id={`${id}-reason`}
              ref={textRef}
              maxLength={DELINQUENCY.reason.max}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={tried && short ? true : undefined}
            />
            {tried && short ? (
              <FormAlert>
                {D.errors.reason(DELINQUENCY.reason.min, DELINQUENCY.reason.max)}
              </FormAlert>
            ) : null}
          </div>
          {save.error ? (
            <FormAlert>
              {save.error instanceof ApiFailure ? save.error.message : t.common.somethingWrongRetry}
            </FormAlert>
          ) : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.payments.reverse.cancel}
            </Button>
            <Button
              type="submit"
              variant={mode === "set" && mark === "procrastinator" ? "danger" : "primary"}
              disabled={save.isPending || blocked !== null}
            >
              {save.isPending ? <Spinner /> : null}
              {retryLabel(save.error, mode === "clear" ? D.saveClear : D.save)}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
