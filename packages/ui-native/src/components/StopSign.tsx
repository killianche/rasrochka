// Знак «Не оформлять» (11.11.2026): перечёркнутый круг ⊘ цветом опасности
// вместо квадрата. Форма отличает его от точки и буквы и без цвета (WCAG 1.4.1).
// Декоративный — смысл несёт слово рядом или подпись строки. В вебе —
// apps/web/src/components/ui/stop-sign.tsx.
import { size as sizes, toneColors } from "@rasrochka/tokens";
import { Icon } from "./Icon";
import { Ban } from "./icons";

export function StopSign({ size = sizes.markStopSmall }: { size?: number }) {
  return <Icon icon={Ban} tone={toneColors.stop.mark} size={size} />;
}
