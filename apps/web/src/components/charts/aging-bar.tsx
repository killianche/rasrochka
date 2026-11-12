// «Возраст долга» (редизайн 11.11.2026): вместо одной полосы с легендой —
// лесенка строк. Каждая группа (1–7 / 8–30 / 31–90 / больше 90 дней) —
// строка, залитая на свою долю долга: длина заливки сразу показывает, где
// деньги, а сумма и число договоров стоят в той же строке, глазу не надо
// бегать между полосой и легендой. Цвет нарастает по возрасту, самая давняя
// группа ещё и штрихована — различима не только цветом (WCAG 1.4.1). Анимация:
// заливки разливаются слева по очереди, сверху вниз (aging-pour в app.css).
import { type AgingBucket, agingBar, formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

/** Знак группы: точка легенды и край строки (≥ 3:1 к surface, WCAG 1.4.11). */
export const AGING_MARK = ["bg-tone-warning", "bg-aging-1", "bg-aging-2", "bg-aging-2"];
/** Заливка строки — тот же цвет, но мягко: текст поверх читается. */
const FILL = ["bg-tone-warning/20", "bg-aging-1/20", "bg-aging-2/25", "bg-aging-2/30 aging-hatch"];

export function AgingBar({
  buckets,
  compact = false,
}: {
  buckets: readonly AgingBucket[];
  /** Плитка «Просрочено» на «Сегодня» и в отчётах: строки плотнее. */
  compact?: boolean;
}) {
  const A = t.today.aging;
  const a = agingBar(buckets);
  if (a.empty) return <p className="text-body-strong text-tone-good-ink">{A.empty}</p>;
  const parts = a.segments.map((s) =>
    A.part(
      A.bucket(s.fromDays, s.toDays),
      formatRub(BigInt(s.amountKop)),
      A.contracts(s.contracts),
    ),
  );
  // Самая давняя группа — то, что владельцу важнее всего вернуть: её доля словами.
  const oldest = a.segments.at(-1);
  const oldShare =
    oldest && oldest.toDays === null && a.segments.length > 1
      ? Math.round(oldest.fraction * 100)
      : null;
  return (
    <div className="flex flex-col gap-sm">
      <ul
        className={cn("flex flex-col", compact ? "gap-xs" : "gap-sm")}
        aria-label={t.visual.aging.label(formatRub(BigInt(a.totalKop)), parts)}
      >
        {a.segments.map((s, i) => (
          <li
            key={s.fromDays}
            className={cn(
              "aging-row relative isolate flex flex-wrap items-center gap-x-md gap-y-xxs overflow-hidden rounded-md bg-surface-2 pr-md pl-lg",
              compact ? "min-h-touch py-xs" : "min-h-row py-sm",
            )}
            style={{ ["--row" as string]: i }}
            title={parts[i]}
          >
            {/* Край — знак группы; заливка — доля долга (не меньше заметной полоски). */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-y-0 left-0 w-xxs",
                AGING_MARK[s.level] ?? AGING_MARK.at(-1),
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                "aging-pour absolute inset-y-0 left-0 -z-10",
                FILL[s.level] ?? FILL.at(-1),
              )}
              style={{ width: `${Math.max(s.fraction * 100, 3)}%` }}
            />
            <span className="flex min-w-0 items-baseline gap-sm whitespace-nowrap">
              <span className="text-body">{A.bucket(s.fromDays, s.toDays)}</span>
              <span className="text-small text-mute tabular">{A.contracts(s.contracts)}</span>
            </span>
            <span className="ml-auto whitespace-nowrap text-body-strong tabular">
              {formatRub(BigInt(s.amountKop))}
            </span>
          </li>
        ))}
      </ul>
      {oldShare !== null && oldest ? (
        <p className="text-small text-mute">
          {A.oldShare(A.bucket(oldest.fromDays, oldest.toDays), oldShare)}
        </p>
      ) : null}
    </div>
  );
}
