// «Подробнее» (цикл 12): второстепенное — справочное, служебное, редкое — под
// одной строкой-кнопкой, чтобы не мозолило глаз. Раскрывается плавно за
// --duration-chart-fill (300 мс; при уменьшении движения — сразу). Закрытое
// содержимое недоступно ни фокусу, ни диктору (inert). Тот же компонент в
// приложениях — ui-native Details.
import { t } from "@rasrochka/texts";
import { type ReactNode, useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";

export function Details({
  summary = t.common.details,
  hint,
  defaultOpen = false,
  openWhen = false,
  children,
  className,
}: {
  summary?: string;
  /** Что внутри, тихо справа: «журнал, документы». */
  hint?: string;
  defaultOpen?: boolean;
  /** Раскрыть, когда станет true (ошибка в поле внутри): поле с ошибкой не прячется. */
  openWhen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen || openWhen);
  useEffect(() => {
    if (openWhen) setOpen(true);
  }, [openWhen]);
  const id = useId();
  return (
    <div className={cn("rounded-lg bg-surface", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-touch w-full cursor-pointer items-center gap-md rounded-lg px-lg py-md text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="text-body-strong">{summary}</span>
        {hint ? (
          <span className="min-w-0 flex-1 truncate text-small text-mute">{hint}</span>
        ) : (
          <span className="flex-1" />
        )}
        <Icon
          name="chevron-down"
          size="md"
          className={cn(
            "text-mute transition-transform duration-(--duration-chart-fill) ease-premium",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={id}
        className={cn(
          "grid transition-[grid-template-rows] duration-(--duration-chart-fill) ease-premium",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden" inert={!open}>
          <div className="flex flex-col gap-lg px-lg pb-lg">{children}</div>
        </div>
      </div>
    </div>
  );
}
