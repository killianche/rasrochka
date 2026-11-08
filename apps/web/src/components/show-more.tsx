// «Показать все · N» на месте (цикл 11, угол А): длинные списки на обзорных
// экранах показывают первые LISTS.previewRows строк (или свой предел), остальное
// раскрывается здесь же, в том же порядке, и сворачивается обратно. Один
// компонент на все экраны: «Сегодня» (Block), очередь решений и журнал админки.
import { LISTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function useShowMore<T>(items: readonly T[], limit: number = LISTS.previewRows) {
  const [open, setOpen] = useState(false);
  const hidden = Math.max(0, items.length - limit);
  return {
    visible: open || hidden === 0 ? items : items.slice(0, limit),
    open,
    hidden,
    toggle: () => setOpen((o) => !o),
  };
}

/** Кнопка под списком; controls — id списка, который она раскрывает. */
export function ShowMoreButton({
  open,
  total,
  controls,
  onToggle,
  className,
}: {
  open: boolean;
  total: number;
  controls?: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <Button
      variant="link"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={cn("min-h-touch self-start", className)}
    >
      {open ? t.common.collapse : t.common.showAll(total)}
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "size-icon-md transition-transform duration-(--duration-press)",
          open && "rotate-180",
        )}
      />
    </Button>
  );
}
