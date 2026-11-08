// Иконка (цикл 12): один набор Lucide через реестр icons.ts, размер — токен
// (sm 16, md 20, lg 24), линия — size.iconStroke. По умолчанию декоративная и
// скрыта от диктора: смысл несёт текст рядом; с `label` — картинка с подписью.
// Тот же компонент в приложениях — packages/ui-native Icon.
import type { IconName } from "@rasrochka/rules";
import { size as sizes } from "@rasrochka/tokens";
import { cn } from "@/lib/utils";
import { ICON_BY_NAME, type LucideIcon } from "./icons";

const SIZE = { sm: "size-icon-sm", md: "size-icon-md", lg: "size-icon" } as const;

export type IconProps = ({ icon: LucideIcon; name?: never } | { name: IconName; icon?: never }) & {
  size?: keyof typeof SIZE;
  /** Подпись для диктора, если иконка несёт смысл одна. */
  label?: string;
  className?: string;
};

export function Icon({ icon, name, size = "lg", label, className }: IconProps) {
  const Glyph = icon ?? ICON_BY_NAME[name as IconName];
  return (
    <Glyph
      className={cn(SIZE[size], "shrink-0", className)}
      strokeWidth={sizes.iconStroke}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
