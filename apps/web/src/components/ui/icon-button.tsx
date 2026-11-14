// Круглая кнопка-иконка 44 (редизайн 10.11.2026, §2.6): действие в строке
// списка («позвонить» на brand-soft) вместо слова в каждой строке, «⋯» и «назад»
// в шапке, стеклянная — на материальной карточке. Подпись — обязательна: для
// диктора (aria-label) и всплывающей подсказкой на ПК (title).
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const TONE = {
  brand: "bg-brand-soft text-brand-soft-ink hover:bg-badge",
  soft: "bg-surface-2 text-ink hover:bg-surface-pressed",
  ghost: "bg-transparent text-mute hover:bg-surface-2",
  glass: "bg-material-chip text-material-ink",
  raised: "bg-surface text-ink ring-1 ring-hairline ring-inset hover:bg-surface-2",
} as const;

export type IconButtonTone = keyof typeof TONE;

export function iconButtonClass(tone: IconButtonTone = "brand", className?: string) {
  return cn(
    "press-round inline-grid size-icon-button shrink-0 cursor-pointer place-items-center rounded-full",
    "transition-colors duration-(--duration-press) ease-premium",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-icon-md [&_svg]:shrink-0",
    TONE[tone],
    className,
  );
}

export function IconButton({
  label,
  tone = "brand",
  asChild = false,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & {
  /** Что делает кнопка: «Позвонить: Зарема Е.». */
  label: string;
  tone?: IconButtonTone;
  /** Ссылка (tel:, маршрут) вместо кнопки. */
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      aria-label={label}
      title={label}
      className={iconButtonClass(tone, className)}
      {...(asChild ? {} : { type })}
      {...props}
    />
  );
}
