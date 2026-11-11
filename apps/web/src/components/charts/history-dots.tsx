// История платежей клиента точками (цикл 10): вовремя / с опозданием / просрочен —
// рядом с буквой в карточке клиента. Логика — packages/core historyDots.
import { type HistoryItemInput, historyDots } from "@rasrochka/core";
import { formatDate, t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

const TONE = {
  good: "bg-tone-good",
  warning: "bg-tone-warning",
  danger: "bg-tone-danger",
} as const;

export function HistoryDots({ items }: { items: readonly HistoryItemInput[] }) {
  const h = historyDots(items);
  // Редизайн 10.11.2026: пустую историю не повторяем словами — причина буквы уже сказала.
  if (h.dots.length === 0) return null;
  return (
    <div className="flex flex-col gap-xs">
      <div role="img" aria-label={h.label} className="flex flex-wrap items-end gap-xxs">
        {h.dots.map((d, i) => (
          <span
            key={`${d.dueDate}-${i}`}
            title={`${formatDate(d.dueDate)} — ${t.visual.dot[d.kind === "onTime" ? "paid" : d.kind === "late" ? "paidLate" : "overdue"]}`}
            className={cn(
              "inline-block w-history rounded-sm",
              d.kind === "onTime" ? "h-history-h" : "h-history-tall",
              TONE[d.tone],
            )}
          />
        ))}
      </div>
      <p className="text-caption text-mute">{h.label}</p>
    </div>
  );
}
