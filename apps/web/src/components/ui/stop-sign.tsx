// Знак «Не оформлять» (11.11.2026): перечёркнутый круг ⊘ цветом опасности
// вместо квадрата — квадрат читался как «пустой флажок». Форма отличает его от
// точки и буквы и без цвета (WCAG 1.4.1). Декоративный: смысл несёт слово рядом
// или подпись строки. Тот же знак в приложениях — packages/ui-native StopSign.
import { size as sizes } from "@rasrochka/tokens";
import { cn } from "@/lib/utils";
import { Ban } from "./icons";

export function StopSign({ className }: { className?: string }) {
  return (
    <Ban
      aria-hidden="true"
      className={cn("size-mark-stop-sm shrink-0 text-tone-stop", className)}
      strokeWidth={sizes.iconStroke + 0.5}
    />
  );
}
