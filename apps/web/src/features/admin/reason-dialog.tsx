// Окно причины отказа или блокировки (админка): у магазина и в проверке витрины.
// Отдельным файлом — чтобы проверка витрины не тянула ссылки карточки магазина
// (карта окон считает переходы по импортам).
import { REVIEW } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useEffect, useId, useRef, useState } from "react";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";

export interface ReasonSpec {
  label: string;
  variant: "primary" | "soft" | "danger";
  /** Нужна причина — откроется окно с полем. */
  reason?: { title: string; hint: string };
}

const REASON_MAX = REVIEW.reasonMax;

/** Причина отказа или блокировки — системное модальное окно; Esc закрывает. */
export function ReasonDialog({
  spec,
  pending,
  error,
  onCancel,
  onSubmit,
}: {
  spec: ReasonSpec;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const fieldId = useId();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
    };
  }, []);
  const empty = reason.trim() === "";
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(100%-2*var(--space-lg),32rem)] rounded-lg bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <form
        className="flex flex-col gap-lg p-xl"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!empty) onSubmit(reason.trim());
        }}
        noValidate
      >
        <h2 id={titleId} className="text-heading">
          {spec.reason?.title ?? spec.label}
        </h2>
        <div className="flex flex-col gap-xs">
          <Label htmlFor={fieldId}>{t.admin.org.reasonLabel}</Label>
          <Textarea
            id={fieldId}
            maxLength={REASON_MAX}
            value={reason}
            autoFocus
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={tried && empty ? true : undefined}
            aria-describedby={`${fieldId}-hint`}
          />
          <p id={`${fieldId}-hint`} className="text-small text-mute">
            {spec.reason?.hint}. {t.common.ofTotal(reason.length, REASON_MAX)}.
          </p>
          {tried && empty ? <FormAlert>{t.admin.org.reasonRequired}</FormAlert> : null}
          {error ? <FormAlert>{error}</FormAlert> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-sm">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.common.cancel}
          </Button>
          <Button type="submit" variant={spec.variant} disabled={pending}>
            {pending ? <Spinner /> : null}
            {spec.label}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
