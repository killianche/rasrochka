// Метка-пилюля рядом с именем или заголовком: «напоминали сегодня», отметка
// просрочки. Тон — цвет смысла (09 §2.2), текст всегда рядом (не только цвет).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONE = {
  brand: "bg-brand-soft text-brand-soft-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger-ink",
  // Подложка видна и на строке-карточке (bg-surface), и на экране; mute / surface-pressed ≥ 4,5:1.
  mute: "bg-surface-pressed text-mute",
} as const;

export function Tag({
  tone = "brand",
  children,
  className,
}: {
  tone?: keyof typeof TONE;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-md py-xxs text-caption",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
