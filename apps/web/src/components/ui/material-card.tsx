// Материальная карточка (редизайн 10.11.2026, §2.3): герой корневого экрана —
// изумрудный градиент, блик справа сверху, тонкий гильош (волны как на
// банкноте, белый 7 %). Не больше одной на экран; вложенных карточек в ней нет.
// Гильош — геометрия (svg), не картинка; диктору не виден.
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const W = 360;
const H = 220;

/** Девять волн: сумма двух синусов со сдвигом фазы (как в макете build.py). */
const GUILLOCHE: readonly string[] = Array.from({ length: 9 }, (_, k) => {
  const ph = k * 0.55;
  const amp = 18 + k * 3.2;
  const points: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = (W * i) / 60;
    const y = H * 0.55 + amp * Math.sin(x / 34 + ph) + 10 * Math.sin(x / 13 + ph * 2);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(" ");
});

export function Guilloche({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute -top-xl -right-xxxl -z-10 h-full w-[min(100%,calc(var(--spacing-sidebar)+var(--space-xl)))] fill-none stroke-material-line",
        className,
      )}
    >
      {GUILLOCHE.map((points) => (
        <polyline key={points.slice(0, 24)} points={points} strokeWidth={1} />
      ))}
    </svg>
  );
}

export function MaterialCard({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section className={cn("material p-xl", className)} {...props}>
      <Guilloche />
      {children}
    </section>
  );
}
