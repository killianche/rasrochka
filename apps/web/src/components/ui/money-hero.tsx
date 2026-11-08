// Главная сумма (цикл 12): одна крупная цифра — ответ на вопрос экрана
// («К оплате сейчас», «Осталось»), над ней подпись, рядом пилюля. Цифра
// перетекает к новому значению по тем же правилам, что CountUpMoney кита
// (packages/ui-native): при первом показе — счёт от 0 за motion.count по
// кривой motion.ease, при смене суммы — от старой к новой; при уменьшении
// движения — сразу итог. Ширину задаёт невидимый итог — ничего не прыгает.
// Диктор сразу слышит итог словами, живые цифры от него скрыты.
import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { motion } from "@rasrochka/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const [x1, y1, x2, y2] = motion.ease;

/** Кубическая кривая ease-out токенов: доля времени → доля пути. */
function ease(p: number): number {
  // Ищем параметр кривой по x (Ньютон, пять шагов хватает для экрана).
  let u = p;
  for (let i = 0; i < 5; i++) {
    const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3 - p;
    const dx = 3 * (1 - u) ** 2 * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u ** 2 * (1 - x2);
    if (Math.abs(dx) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }
  return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u ** 2 * y2 + u ** 3;
}

const reduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Рубли на экране сейчас: от прошлого значения к новому. */
function useFlow(kop: bigint): bigint {
  const target = Number(kop / 100n);
  const [shown, setShown] = useState(() => (reduced() ? target : 0));
  const from = useRef(reduced() ? target : 0);
  useEffect(() => {
    if (reduced()) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / motion.count);
      const value = Math.round(origin + (target - origin) * ease(p));
      setShown(value);
      from.current = value;
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown === target ? kop : BigInt(shown) * 100n;
}

export function MoneyHero({
  label,
  kop,
  pill,
  sub,
  tone = "ink",
  className,
}: {
  label: string;
  kop: bigint;
  /** Пилюля рядом с суммой: «Просрочка · 40 дней». */
  pill?: ReactNode;
  /** Тихая строка под суммой: «Осталось всего 50 414 ₽». */
  sub?: ReactNode;
  tone?: "ink" | "danger";
  className?: string;
}) {
  const shown = useFlow(kop);
  return (
    <div className={cn("flex min-w-0 flex-col gap-xxs", className)}>
      <p className="text-small text-mute">{label}</p>
      <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
        <p
          className={cn(
            "relative text-display tabular",
            tone === "danger" ? "text-danger-ink" : "text-ink",
          )}
        >
          <span className="sr-only">{rubAccessibilityLabel(kop)}</span>
          <span aria-hidden="true" className="invisible">
            {formatRub(kop)}
          </span>
          <span aria-hidden="true" className="absolute inset-0">
            {formatRub(shown)}
          </span>
        </p>
        {pill}
      </div>
      {sub ? <p className="text-small text-mute tabular">{sub}</p> : null}
    </div>
  );
}
