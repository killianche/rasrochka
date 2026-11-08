// Мини-график (цикл 10, сравнение — цикл 11): «Пришло за 14 дней». Сумма крупно
// над линией, пунктиром — прошлые 14 дней на той же высоте (packages/core
// sparklinePair), подпись «+12 % к прошлым двум неделям». Все нули и в прошлом
// ничего — не «график из нулей», а текст. Подпись для диктора — итог и лучший день.
import { formatRub, type PeriodChange, periodChange, sparklinePair } from "@rasrochka/core";
import { type ChangePeriod, t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

const W = 100;
const H = 32;

/** «+12 % к прошлым двум неделям»; null — сравнивать не с чем. */
export function changeText(change: PeriodChange, period: ChangePeriod): string | null {
  const C = t.visual.change;
  switch (change.kind) {
    case "up":
      return C.up(change.share ?? 0, period);
    case "down":
      return C.down(change.share ?? 0, period);
    case "same":
      return C.same(period);
    case "new":
      return C.new(period);
    case "none":
      return null;
  }
}

export function Sparkline({
  values,
  previous = [],
  days,
}: {
  values: readonly number[];
  /** Прошлый период той же длины — пунктиром. */
  previous?: readonly number[];
  days: number;
}) {
  const pair = sparklinePair(values, previous, W, H);
  const s = pair.current;
  const T = t.visual.today;
  if (s.empty && pair.previous === null) {
    return <p className="text-small text-mute">{T.sparkEmpty(days)}</p>;
  }
  const prevTotal = previous.reduce((sum, v) => sum + v, 0);
  const change = periodChange(s.total, prevTotal);
  const changeLine = changeText(change, "twoWeeks");
  const last = s.points.at(-1);
  return (
    <figure className="flex flex-col gap-xs">
      <figcaption className="text-small-strong text-mute">{T.spark(days)}</figcaption>
      <p className="text-heading tabular" aria-hidden="true">
        {formatRub(BigInt(s.total))}
      </p>
      <svg
        viewBox={`-2 -2 ${W + 4} ${H + 4}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={[
          T.sparkLabel(days, formatRub(BigInt(s.total)), formatRub(BigInt(s.max))),
          changeLine,
        ]
          .filter(Boolean)
          .join(". ")}
        className="h-spark w-full overflow-visible"
      >
        {pair.previous ? (
          <path
            d={pair.previous.path}
            className="fill-none stroke-mute"
            strokeWidth={1.5}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        ) : null}
        {s.empty ? null : (
          <>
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
          </>
        )}
      </svg>
      {changeLine ? (
        <p
          className={cn(
            "text-small tabular",
            change.kind === "up" ? "text-tone-good-ink" : "text-mute",
          )}
          aria-hidden="true"
        >
          {changeLine}
          {pair.previous ? <span className="text-mute"> · {T.sparkPrevious}</span> : null}
        </p>
      ) : null}
    </figure>
  );
}
