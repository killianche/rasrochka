// «Напомнить со своего телефона» (E1.11, D-048; 03 1.29): готовый текст с
// сервера (t.reminders, имя продавца, сумма, дата, ссылка на вход в приложение
// покупателя). На телефоне — системное меню «Поделиться» (navigator.share):
// продавец сам выбирает WhatsApp, MAX или SMS. На компьютере — окно с текстом,
// «Скопировать», WhatsApp и SMS. Факт «напомнили» — в журнал договора; больше
// REMINDERS.perContractDay в день — нельзя (без давления).
import { waPhone } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { contractReminder, logReminder } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { MessageCircle } from "@/components/ui/icons";
import { FormAlert } from "@/features/auth/form-alert";
import { invalidateMoney } from "@/features/payments/invalidate";

const R = t.reminders;
type Channel = "share" | "copy" | "whatsapp" | "sms";

/** Телефон с меню «Поделиться»: палец, а не мышь, и navigator.share есть. */
function canShare(): boolean {
  return (
    typeof navigator.share === "function" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

/**
 * Напоминание как действие (цикл 11): его зовут и кнопка, и пункт меню строки
 * «Ещё» на «Сегодня». start — текст с сервера, на телефоне сразу «Поделиться»,
 * иначе окно; dialog — окно, его надо отрисовать рядом с тем, что зовёт start.
 */
export function useReminder(contractId: string) {
  const queryClient = useQueryClient();
  // Ключ повтора — один на одно напоминание (открытие), а не на всю страницу
  // (ревью цикла 8): иначе второе напоминание было повтором первого и предел не работал.
  const key = useRef(crypto.randomUUID());
  const [open, setOpen] = useState(false);
  const reminder = useMutation({ mutationFn: () => contractReminder(contractId) });
  const logged = useMutation({
    mutationFn: (channel: Channel) => logReminder(contractId, key.current, channel),
    onSuccess: () => invalidateMoney(queryClient, contractId),
  });
  const start = async () => {
    key.current = crypto.randomUUID();
    logged.reset();
    const r = await reminder.mutateAsync().catch(() => null);
    if (r === null) {
      setOpen(true);
      return;
    }
    if (r.remindedToday < r.limit && canShare()) {
      try {
        await navigator.share({ text: r.text });
        logged.mutate("share");
      } catch {
        // Закрыл меню — ничего не отправлено и не записано.
      }
      return;
    }
    setOpen(true);
  };
  const dialog = open ? (
    <ModalDialog title={R.title} onClose={() => setOpen(false)}>
      {() => (
        <ReminderBody
          reminder={reminder.data ?? null}
          error={reminder.error}
          logged={logged.data?.remindedToday ?? null}
          logError={logged.error}
          onLog={(c) => logged.mutate(c)}
          onClose={() => setOpen(false)}
        />
      )}
    </ModalDialog>
  ) : null;
  return { start: () => void start(), pending: reminder.isPending, dialog };
}

export function RemindButton({
  contractId,
  name,
  variant = "ghost",
}: {
  contractId: string;
  /** Кому — для читалки: «Напомнить Зарема Е. со своего телефона». */
  name: string;
  variant?: "ghost" | "soft";
}) {
  const r = useReminder(contractId);
  return (
    <>
      <Button
        variant={variant}
        onClick={r.start}
        disabled={r.pending}
        aria-label={R.buttonLabel(name)}
      >
        {r.pending ? <Spinner /> : <MessageCircle className="size-icon-md" aria-hidden="true" />}
        {R.button}
      </Button>
      {r.dialog}
    </>
  );
}

function ReminderBody({
  reminder,
  error,
  logged,
  logError,
  onLog,
  onClose,
}: {
  reminder: {
    text: string;
    phone: string | null;
    whatsapp?: string | null;
    remindedToday: number;
    limit: number;
  } | null;
  error: unknown;
  logged: number | null;
  logError: unknown;
  onLog: (channel: Channel) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (reminder === null) {
    return (
      <FormAlert>
        {error instanceof ApiFailure ? error.message : t.common.somethingWrongRetry}
      </FormAlert>
    );
  }
  const used = logged ?? reminder.remindedToday;
  if (logged === null && reminder.remindedToday >= reminder.limit) {
    return (
      <div className="flex flex-col gap-lg">
        <p className="text-body">{R.tooMany(reminder.limit)}</p>
        <Button onClick={onClose}>{R.close}</Button>
      </div>
    );
  }
  const phone = reminder.phone;
  // WhatsApp — на отдельный номер, если магазин его указал (D-101); SMS — на телефон.
  const wa = reminder.whatsapp ?? phone;
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-small text-mute">{R.hint}</p>
      <p className="whitespace-pre-wrap rounded-md bg-surface-2 p-lg text-body">{reminder.text}</p>
      {copied ? (
        <p className="text-small text-brand-soft-ink" role="status">
          {R.copied}
        </p>
      ) : null}
      {used > 0 ? <p className="text-small text-mute">{R.remindedToday}</p> : null}
      {logError ? (
        <FormAlert>
          {logError instanceof ApiFailure ? logError.message : t.common.somethingWrongRetry}
        </FormAlert>
      ) : null}
      <div className="flex flex-wrap gap-sm">
        <Button
          onClick={() => {
            void navigator.clipboard?.writeText(reminder.text).then(() => setCopied(true));
            onLog("copy");
          }}
        >
          {R.copy}
        </Button>
        {wa ? (
          <a
            href={`https://wa.me/${waPhone(wa)}?text=${encodeURIComponent(reminder.text)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onLog("whatsapp")}
            className={buttonVariants({ variant: "soft" })}
          >
            {R.whatsapp}
          </a>
        ) : null}
        {phone ? (
          <a
            href={`sms:${phone}?&body=${encodeURIComponent(reminder.text)}`}
            onClick={() => onLog("sms")}
            className={buttonVariants({ variant: "soft" })}
          >
            {R.sms}
          </a>
        ) : null}
        {wa || phone ? null : <p className="text-small text-mute">{R.noPhone}</p>}
      </div>
    </div>
  );
}
