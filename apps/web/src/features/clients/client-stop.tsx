// «Как платит» и «Не оформлять» в карточке клиента (цикл 10, D-090, D-091):
// буква с причинами, отметка магазина с причиной, кто и когда поставил.
// Ставит и снимает только владелец (clients.stop); видят — сотрудники этого
// магазина. Слов «чёрный список» нет (05 §4.4, THREAT_WORDS).

import { CLIENT_STOP, type ClientStopReason, stopNeedsComment } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useCan } from "@/access/can";
import {
  type ClientCard,
  type ClientMark,
  clearStop,
  clientQueryOptions,
  setStop,
} from "@/api/adapter";
import { MarkDot } from "@/components/client-mark";
import { ModalDialog } from "@/components/modal-dialog";
import { RowMenu } from "@/components/row-menu";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field, FormGrid, Textarea } from "@/components/ui/field";
import { Ban } from "@/components/ui/icons";
import { StopSign } from "@/components/ui/stop-sign";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";

const M = t.clientMark;

/**
 * «Как платит» (редизайн 10.11.2026): буква и слово, почему — коротко тихим
 * текстом, история — столбиками. Пустая история не повторяет причину словами.
 */
export function MarkBlock({
  mark,
  history,
  plain = false,
}: {
  mark: ClientMark;
  history?: ReactNode;
  /** Внутри «Подробнее» — без своей карточки (вложенных карточек нет). */
  plain?: boolean;
}) {
  return (
    <section
      className={cn("flex flex-col gap-md", plain ? "" : "card p-lg")}
      aria-labelledby="mark-title"
    >
      <div className="flex items-center gap-md">
        <MarkDot letter={mark.letter} large />
        <h2 id="mark-title" className="text-heading">
          {M.short[mark.letter]}
        </h2>
      </div>
      {mark.reasons.length > 0 ? (
        <ul className="flex flex-col gap-xxs text-small text-mute">
          {mark.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
      {history}
    </section>
  );
}

/** Отметка «Не оформлять» на виду: мягкая плашка, причина, кто и когда. */
export function StopPlate({ client }: { client: ClientCard }) {
  const stop = client.mark.stop;
  if (!stop) return null;
  return (
    <section
      aria-label={M.stop.title}
      className="flex flex-col gap-xs rounded-lg bg-tone-stop-soft p-lg text-tone-stop-ink"
    >
      <p className="flex items-center gap-sm text-body-strong">
        <StopSign className="size-mark-stop" />
        {M.stop.mark}: {M.stop.reasons[stop.reason]}
      </p>
      {stop.comment ? <p className="text-small">{stop.comment}</p> : null}
      <p className="text-small text-mute">
        {M.stop.since(stop.setByName ?? "—", formatDate(stop.setAt))}
      </p>
    </section>
  );
}

/** «⋯» в шапке карточки: поставить или снять «Не оформлять» (только владелец). */
export function StopMenu({ client }: { client: ClientCard }) {
  const can = useCan("clients.stop");
  const [dialog, setDialog] = useState<"set" | "clear" | null>(null);
  const stop = client.mark.stop;
  if (!can) return null;
  return (
    <>
      <RowMenu
        who={`${client.lastName} ${client.firstName}`}
        actions={[
          {
            key: "stop",
            label: stop ? M.stop.clear : M.stop.set,
            icon: Ban,
            onSelect: () => setDialog(stop ? "clear" : "set"),
          },
        ]}
      />
      {dialog === "set" ? (
        <SetStopDialog personId={client.id} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === "clear" ? (
        <ClearStopDialog personId={client.id} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}

function useSaved(personId: string, onClose: () => void) {
  const queryClient = useQueryClient();
  return (card: ClientCard) => {
    queryClient.setQueryData(clientQueryOptions(personId).queryKey, card);
    // Буква и ⊘ — во всех списках: клиенты, договоры, «Сегодня».
    void queryClient.invalidateQueries({ queryKey: ["clients"] });
    void queryClient.invalidateQueries({ queryKey: ["contracts"] });
    void queryClient.invalidateQueries({ queryKey: ["today"] });
    onClose();
  };
}

function SetStopDialog({ personId, onClose }: { personId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ClientStopReason>(CLIENT_STOP.reasons[0]);
  const [comment, setComment] = useState("");
  const [tried, setTried] = useState(false);
  const saved = useSaved(personId, onClose);
  const save = useMutation({
    mutationFn: () => setStop(personId, { reason, comment: comment.trim() || null }),
    onSuccess: saved,
  });
  const missing = stopNeedsComment(reason) && comment.trim() === "";
  return (
    <ModalDialog title={M.stop.title} onClose={onClose}>
      {() => (
        <form
          className="flex flex-col gap-lg"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!missing) save.mutate();
          }}
        >
          <p className="text-small text-mute">{M.stop.lead}</p>
          <FormGrid>
            <ChoiceChips
              legend={M.stop.reason}
              value={reason}
              onChange={setReason}
              options={CLIENT_STOP.reasons.map((r) => ({ value: r, label: M.stop.reasons[r] }))}
            />
            <Field
              label={stopNeedsComment(reason) ? M.stop.commentRequired : M.stop.comment}
              hint={M.stop.commentHint}
              error={tried && missing ? M.stop.commentRequired : undefined}
            >
              <Textarea
                value={comment}
                maxLength={CLIENT_STOP.commentMax}
                onChange={(e) => setComment(e.target.value)}
              />
            </Field>
          </FormGrid>
          {save.error ? <FormAlert>{failureText(save.error, 0)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Spinner /> : null}
              {save.isPending ? M.stop.sending : M.stop.submit}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

function ClearStopDialog({ personId, onClose }: { personId: string; onClose: () => void }) {
  const saved = useSaved(personId, onClose);
  const clear = useMutation({ mutationFn: () => clearStop(personId), onSuccess: saved });
  return (
    <ModalDialog title={M.stop.clearTitle} onClose={onClose}>
      {() => (
        <div className="flex flex-col gap-lg">
          <p className="text-small text-mute">{M.stop.clearLead}</p>
          {clear.error ? <FormAlert>{failureText(clear.error, 0)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button onClick={() => clear.mutate()} disabled={clear.isPending}>
              {clear.isPending ? <Spinner /> : null}
              {M.stop.clearSubmit}
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
