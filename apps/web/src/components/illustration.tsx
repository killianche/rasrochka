// Иллюстрация «Рисунок» из общего набора (@rasrochka/illustrations) — та же, что в
// приложениях: цветной контур глубоким синим бренда, сдвинутая заливка бренда
// (D-143). Цвета — CSS-переменные токенов, поэтому «Небо» и «Тетрадь» (data-theme) меняют рисунок без перерисовки.
// Декоративная: скрыта от диктора, смысл несёт текст рядом. Размер задан заранее —
// вёрстка не прыгает. float — мягко парит (цикл 14).
import { type IllustrationName, INK, INK_CSS, inkLayers } from "@rasrochka/illustrations";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const SIZE = {
  sm: "size-art-sm",
  md: "size-art-md",
  lg: "size-art-lg",
  hero: "size-art-hero",
} as const;

export function Illustration({
  name,
  size = "md",
  float = false,
  className,
}: {
  name: IllustrationName;
  size?: keyof typeof SIZE;
  float?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${INK.viewBox} ${INK.viewBox}`}
      aria-hidden="true"
      focusable="false"
      data-art={name}
      className={cn(
        SIZE[size],
        "shrink-0 select-none overflow-visible",
        float && "float",
        className,
      )}
    >
      {inkLayers(name).map((l, i) => {
        const style: CSSProperties =
          l.mode === "fill"
            ? { fill: INK_CSS[l.paint], stroke: "none" }
            : {
                fill: "none",
                stroke: INK_CSS[l.paint],
                strokeWidth: l.bold ? INK.boldStroke : INK.stroke,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                vectorEffect: "non-scaling-stroke",
              };
        const g = l.geometry;
        const shape =
          g.kind === "path" ? (
            <path d={g.d} style={style} transform={l.transform} />
          ) : g.kind === "rect" ? (
            <rect
              x={g.x}
              y={g.y}
              width={g.width}
              height={g.height}
              rx={g.rx}
              style={style}
              transform={l.transform}
            />
          ) : (
            <circle cx={g.cx} cy={g.cy} r={g.r} style={style} transform={l.transform} />
          );
        return (
          // Слои неизменны и идут по порядку рисунка — номер слоя и есть ключ.
          <g key={i} transform={l.shifted ? `translate(${INK.shift} ${INK.shift})` : undefined}>
            {shape}
          </g>
        );
      })}
    </svg>
  );
}
