// Мини-график (цикл 10): «Пришло за 14 дней». Точки — packages/core sparkline;
// все нули — не «график из нулей», а текст. Подпись для диктора — итог и лучший день.
import { formatRub, sparkline } from "@rasrochka/core";
import { t } from "@rasrochka/texts";

const W = 100;
const H = 32;

export function Sparkline({ values, days }: { values: readonly number[]; days: number }) {
  const s = sparkline(values, W, H);
  const T = t.visual.today;
  if (s.empty) return <p className="text-small text-mute">{T.sparkEmpty(days)}</p>;
  const last = s.points.at(-1);
  return (
    <figure className="flex flex-col gap-xs">
      <svg
        viewBox={`-2 -2 ${W + 4} ${H + 4}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={T.sparkLabel(days, formatRub(BigInt(s.total)), formatRub(BigInt(s.max)))}
        className="h-spark w-full overflow-visible"
      >
        <path d={`${s.path} L${W} ${H} L0 ${H} Z`} className="fill-tone-good-soft" />
        <path
          d={s.path}
          className="spark-draw fill-none stroke-tone-good"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last ? (
          <circle
            cx={last[0]}
            cy={last[1]}
            r={2.5}
            className="fill-tone-good"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      <figcaption className="text-caption text-mute">{T.spark(days)}</figcaption>
    </figure>
  );
}
