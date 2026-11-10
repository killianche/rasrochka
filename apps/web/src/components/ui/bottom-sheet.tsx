// Лист снизу (цикл 12): короткая дополнительная задача поверх экрана. На
// телефоне — лист от нижнего края, на ПК — панель справа во всю высоту (как
// карточка деталей у Stripe). Родной <dialog>: Esc и «Закрыть» закрывают,
// нажатие мимо листа — тоже, фокус возвращается на кнопку, которая открыла.
// Выезжает за --duration-chart-fill (300 мс), при уменьшении движения — сразу.
// Тот же компонент в приложениях — ui-native Sheet.
import { t } from "@rasrochka/texts";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { returnFocus, takeOpener } from "@/lib/focus-return";
import { Button } from "./button";
import { Icon } from "./icon";

export function BottomSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    // Открыли из меню «⋯» — вернём на «⋯», а не на исчезнувший пункт (lib/focus-return).
    const opener = takeOpener();
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      returnFocus(opener);
    };
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: мимо листа — мышь и палец; с клавиатуры закрывает Esc
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet overflow-y-auto bg-canvas p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex flex-col gap-lg px-lg pt-md pb-[max(var(--space-xl),env(safe-area-inset-bottom))] md:p-xl">
        <span
          aria-hidden="true"
          className="mx-auto h-xxs w-xxxl rounded-full bg-hairline md:hidden"
        />
        <div className="flex items-start justify-between gap-md">
          <h2 id={titleId} className="text-heading">
            {title}
          </h2>
          <Button variant="soft" size="icon" aria-label={t.common.close} onClick={onClose}>
            <Icon name="x" size="md" />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
