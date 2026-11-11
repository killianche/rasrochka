// Счётчик раздела (редизайн 10.11.2026, §4): круглый бейдж вместо « · 5» текстом;
// у просрочки — danger-soft. Для диктора число уже в заголовке (sr-only рядом).
import { cn } from "@/lib/utils";

export function Count({
  value,
  tone = "neutral",
  className,
}: {
  value: number;
  tone?: "neutral" | "danger";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-grid h-avatar-badge min-w-avatar-badge place-items-center rounded-full px-xs text-caption tabular",
        "[font-weight:var(--font-weight-small-strong)]",
        tone === "danger" ? "bg-danger-soft text-danger-ink" : "bg-surface-2 text-mute",
        className,
      )}
    >
      {value}
    </span>
  );
}
