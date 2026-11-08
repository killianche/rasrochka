// Модальное окно на родном <dialog>: открывается сразу, Esc и «Отмена»
// закрывают, фокус возвращается на кнопку, которая окно открыла. Ширина — до
// формы на компьютере, на телефоне — во всю ширину с отступами.
import { type ReactNode, useEffect, useId, useRef } from "react";

export function ModalDialog({
  title,
  hideTitle = false,
  onClose,
  children,
}: {
  title: string;
  /** Заголовок только для диктора: внутри свой крупный (экран успеха, цикл 12). */
  hideTitle?: boolean;
  onClose: () => void;
  children: (titleId: string) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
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
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(100%-2*var(--space-lg),32rem)] max-h-[calc(100dvh-2*var(--space-lg))] overflow-y-auto rounded-lg bg-canvas p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col gap-lg p-xl">
        <h2 id={titleId} className={hideTitle ? "sr-only" : "text-heading"}>
          {title}
        </h2>
        {children(titleId)}
      </div>
    </dialog>
  );
}
