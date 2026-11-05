// Метка-пилюля рядом с именем или заголовком: «просит отсрочку», отметка
// просрочки. Тон — цвет смысла (09 §2.2), текст всегда рядом (не только цвет).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONE = {
  brand: "bg-brand-soft text-brand-soft-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger-ink",
  mute: "bg-surface text-mute",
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
        "inline-flex items-center rounded-full px-md py-xxs text-caption-strong",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
