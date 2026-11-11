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

/**
 * Мини-график в подвале героя «Сегодня» (редизайн 10.11.2026): «За 14 дней»,
 * сумма и мятная линия на материале; прошлые две недели — пунктиром дорожки.
 * Линия — только когда приход был больше чем в один день (§7: иначе почти пусто).
 * Изменение «+12 % …» — строкой, только если оно есть (рост или спад); итог,
 * лучший день и сравнение — всегда в подписи для диктора.
 */
export function HeroSpark({
  values,
  previous = [],
  days,
  wide = false,
}: {
  values: readonly number[];
  previous?: readonly number[];
  days: number;
  /** ПК: график во всю правую колонку героя. */
  wide?: boolean;
}) {
  const pair = sparklinePair(values, previous, W, H);
  const s = pair.current;
  const T = t.visual.today;
  const prevTotal = previous.reduce((sum, v) => sum + v, 0);
  const change = periodChange(s.total, prevTotal);
  const changeLine = changeText(change, "twoWeeks");
  const daysWithMoney = values.filter((v) => v > 0).length;
  const showLine = !s.empty && (daysWithMoney > 1 || pair.previous !== null);
  const last = s.points.at(-1);
  const spoken = s.empty
    ? T.sparkEmpty(days)
    : [T.sparkLabel(days, formatRub(BigInt(s.total)), formatRub(BigInt(s.max))), changeLine]
        .filter(Boolean)
        .join(". ");
  return (
    <figure
      aria-label={spoken}
      className={cn(
        "flex min-w-0 gap-md",
        wide ? "h-full flex-col justify-between" : "flex-wrap items-end justify-between",
      )}
    >
      <figcaption className="flex min-w-0 flex-col" aria-hidden="true">
        <span className="text-label text-material-ink-2">{T.hero14(days)}</span>
        <span className="text-body-strong text-material-ink tabular">
          {formatRub(BigInt(s.total))}
        </span>
        {changeLine && (change.kind === "up" || change.kind === "down") ? (
          <span className="text-small text-material-ink-2 tabular">{changeLine}</span>
        ) : null}
      </figcaption>
      {showLine ? (
        <svg
          viewBox={`-2 -2 ${W + 4} ${H + 4}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className={cn("overflow-visible", wide ? "h-bars w-full" : "h-spark w-bars")}
        >
          {pair.previous ? (
            <path
              d={pair.previous.path}
              className="fill-none stroke-material-track"
              strokeWidth={1.5}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ) : null}
          <path d={`${s.path} L${W} ${H} L0 ${H} Z`} className="fill-material-line" />
          <path
            d={s.path}
            className="spark-draw fill-none stroke-material-fill"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {last ? (
            <circle cx={last[0]} cy={last[1]} r={2.5} className="fill-material-fill" />
          ) : null}
        </svg>
      ) : null}
    </figure>
  );
}
