// Столбики (цикл 11): «Придёт по графику» по неделям и месяцам. Высоты —
// packages/core bars (сумма столбиков = сумма периодов), здесь только рисунок:
// короткая сумма над столбиком, подпись под ним, пустой период — пунктирная
// черта и «нет», а не «0 ₽ · 0 платежей». С onPick столбик — кнопка (≥ 44 px),
// выбранный — сплошной, остальные — светлые.
import { bars, formatRub, formatRubCompact } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

export interface BarItem {
  key: string;
  /** Под столбиком: «5 нояб.», «дек.». */
  label: string;
  /** Для диктора и списка: «5–11 ноября». */
  fullLabel: string;
  amountKop: number;
  count: number;
}

export function Bars({
  title,
  items,
  selectedKey,
  onPick,
  tall = false,
}: {
  title: string;
  items: readonly BarItem[];
  selectedKey?: string | null;
  onPick?: (key: string) => void;
  /** Свой экран прогноза — выше, «Сегодня» — короче. */
  tall?: boolean;
}) {
  const V = t.visual.bars;
  const b = bars(items, { minFraction: 0.04 });
  const label = V.label(
    title,
    b.bars.map((x, i) => {
      const name = items[i]?.fullLabel ?? x.key;
      return x.empty ? V.empty(name) : V.part(name, formatRub(BigInt(x.amountKop)));
    }),
  );
  // Три общие строки на все столбики (сумма, столбик, дата; subgrid): подпись в
  // две строки у одного столбика не сдвигает основание остальных (снимки цикла 11).
  const grid = {
    className: "grid gap-x-xs",
    style: {
      gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
      gridTemplateRows: "auto auto auto",
    },
  };
  const columns = b.bars.map((x, i) => {
    const item = items[i] as BarItem;
    const selected = selectedKey === x.key;
    const dim = selectedKey !== undefined && selectedKey !== null && !selected;
    const body = (
      <>
        <span
          className={cn(
            "w-full self-end text-center text-caption leading-tight tabular",
            x.empty ? "text-mute" : "text-ink [font-weight:var(--font-weight-small-strong)]",
          )}
          // В кнопке видимые сумма и дата — начало её имени для диктора (WCAG 2.5.3).
          aria-hidden={onPick ? undefined : true}
        >
          {x.empty ? t.today.forecast.barEmpty : <CompactAmount kop={x.amountKop} />}
        </span>
        <span
          className={cn("flex w-full items-end justify-center", tall ? "h-bars-tall" : "h-bars")}
          aria-hidden="true"
        >
          {x.empty ? (
            <span className="w-full border-t border-dashed border-hairline" />
          ) : (
            <span
              // Невыбранный — контур фирменного цвета (≥ 3:1 на карточке), а не бледная
              // заливка ≈ 1:1 (разбор цикла 12, Б-6).
              className={cn(
                "bar-grow block w-full max-w-avatar-cap origin-bottom rounded-t-md rounded-b-sm",
                dim ? "border-2 border-brand bg-transparent" : "bg-brand",
              )}
              style={{ height: `${x.fraction * 100}%` }}
            />
          )}
        </span>
        {/* Дата — в ширину столбика: «22 нояб.» в узкой колонке переносится, а не слипается. */}
        <span
          className="w-full self-start text-center text-caption leading-tight text-mute"
          aria-hidden={onPick ? undefined : true}
        >
          {item.label}
        </span>
        {onPick ? (
          <span className="sr-only">
            {x.empty
              ? V.empty(item.fullLabel)
              : V.part(item.fullLabel, formatRub(BigInt(x.amountKop)))}
          </span>
        ) : null}
      </>
    );
    return onPick ? (
      <button
        key={x.key}
        type="button"
        onClick={() => onPick(x.key)}
        aria-pressed={selected}
        className={cn(
          "row-span-3 grid min-h-touch min-w-0 cursor-pointer grid-rows-subgrid justify-items-center gap-y-xxs rounded-md px-xxs pt-xs pb-xxs",
          "outline-none focus-visible:ring-2 focus-visible:ring-brand",
          selected ? "bg-surface-2" : "hover:bg-surface-2",
        )}
      >
        {body}
      </button>
    ) : (
      <div
        key={x.key}
        className="row-span-3 grid min-w-0 grid-rows-subgrid justify-items-center gap-y-xxs px-xxs"
      >
        {body}
      </div>
    );
  });
  // Кнопки — группа (диктор читает каждый столбик); без касания — одна картинка с итогом.
  return onPick ? (
    <fieldset aria-label={label} className="m-0 min-w-0 border-0 p-0">
      <div {...grid}>{columns}</div>
    </fieldset>
  ) : (
    <div role="img" aria-label={label} {...grid}>
      {columns}
    </div>
  );
}

/**
 * «145 тыс ₽» над столбиком: в узкой колонке (6 столбиков на 390 px) единица
 * переносится под число — «145 / тыс ₽», а не налезает на соседний столбик.
 */
function CompactAmount({ kop }: { kop: number }) {
  const text = formatRubCompact(BigInt(kop));
  const m = /^(.*\d)\u00a0(\D.*)$/.exec(text);
  if (m === null) return text;
  return (
    <>
      <span className="whitespace-nowrap">{m[1]}</span>{" "}
      <span className="whitespace-nowrap">{m[2]}</span>
    </>
  );
}
