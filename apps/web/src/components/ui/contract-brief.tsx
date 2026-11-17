// Коротко о договоре в строке списка (11.11.2026, просьба владельца): что купили
// и отрезки по платежам (16.11.2026 вместо шкалы «был платёж → срок»). Один кусок
// для строк рассрочек — правка здесь меняет все.
import { t } from "@rasrochka/texts";
import type { PaySegments as Segments } from "@rasrochka/views";
import { cn } from "@/lib/utils";

const B = t.contracts.brief;

/** «Холодильник LG · 3 товара» — одна строка, длинное обрезается многоточием. */
export function GoodsLine({
  goods,
  className,
}: {
  goods: { name: string; count: number } | null;
  className?: string;
}) {
  if (!goods) return null;
  const text = B.goods(goods.name, goods.count);
  return (
    <span className={cn("block min-w-0 truncate text-small text-mute", className)} title={text}>
      {text}
    </span>
  );
}

/** Больше стольких платежей — сплошная полоса долями: отрезки слиплись бы в кашу. */
const SEGMENTS_MAX = 24;

/**
 * Отрезки по платежам (владелец 16.11.2026: вместо шкалы «был → срок», разбор
 * финансиста): оплаченные — фирменным цветом, просроченные — красным, текущий
 * (срок сегодня или льготные дни) — латунной обводкой, будущие — серые. Ширина
 * блока одна при любом числе платежей — строки стоят ровной колонкой.
 */
export function PaySegments({
  segments,
  closed = false,
  className,
}: {
  segments: Segments;
  /** Погашен: всё заполнено, тише. */
  closed?: boolean;
  className?: string;
}) {
  const { total, paid, late, current, caption, lateNote, spoken } = segments;
  return (
    <span
      className={cn("flex min-w-0 flex-col gap-xxs", closed && "opacity-60", className)}
      role="img"
      aria-label={spoken}
    >
      {total > SEGMENTS_MAX ? (
        <span
          aria-hidden="true"
          className="flex h-staff-bar overflow-hidden rounded-full bg-surface-2"
        >
          <span className="bg-brand" style={{ width: `${(paid / total) * 100}%` }} />
          <span className="bg-danger" style={{ width: `${(late / total) * 100}%` }} />
        </span>
      ) : (
        <span aria-hidden="true" className={cn("flex", total > 12 ? "gap-px" : "gap-xxs")}>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-staff-bar min-w-0 flex-1 rounded-full",
                i < paid
                  ? "bg-brand"
                  : i < paid + late
                    ? "bg-danger"
                    : i === paid + late && current
                      ? "bg-surface-2 ring-1 ring-tone-warning ring-inset"
                      : "bg-surface-2",
              )}
            />
          ))}
        </span>
      )}
      {/* Подпись объясняет цвета отрезков: «оплачено 0 из 6 · просрочено 2» (владелец 17.11.2026). */}
      <span
        aria-hidden="true"
        className="flex flex-wrap gap-x-xs text-caption text-mute tabular whitespace-nowrap"
      >
        <span>{caption}</span>
        {lateNote && !closed ? (
          <span className="text-danger-ink">
            <span className="text-mute">· </span>
            {lateNote}
          </span>
        ) : null}
      </span>
    </span>
  );
}
