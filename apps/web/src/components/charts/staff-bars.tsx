// «Кто сколько принял» полосками (цикл 11): длина — доля от лучшего
// (packages/core barList), сумма и число платежей — рядом цифрой.
import { barList, formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";

export function StaffBars({
  rows,
  label = t.visual.staffBars,
}: {
  rows: readonly { name: string | null; amountKop: number; count: number }[];
  /** Подпись для диктора (по умолчанию «Кто сколько принял»; в «Кассе» — и способы). */
  label?: (parts: string[]) => string;
}) {
  const list = barList(rows);
  const name = (n: string | null) => n ?? t.today.staffNoName;
  return (
    <ul
      aria-label={label(
        list.map(
          (r) => `${name(r.name)} — ${formatRub(BigInt(r.amountKop))}, ${t.cash.payments(r.count)}`,
        ),
      )}
      className="flex flex-col gap-sm"
    >
      {list.map((r, i) => (
        // Имя может повториться или отсутствовать — ключ по месту в списке.
        <li key={`${i}-${r.name}`} className="flex flex-col gap-xxs" aria-hidden="true">
          {/* Узкое окно (зум 200 %) — сумма переносится под имя, а не раздвигает экран. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-md">
            <span className="min-w-0 truncate text-small">{name(r.name)}</span>
            <span className="text-small text-mute tabular">
              {`${formatRub(BigInt(r.amountKop))} · ${t.cash.payments(r.count)}`}
            </span>
          </div>
          <div className="h-staff-bar overflow-hidden rounded-full bg-hairline">
            <div
              className="fill-grow h-full origin-left rounded-full bg-tone-good"
              style={{ transform: `scaleX(${r.fraction})` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
