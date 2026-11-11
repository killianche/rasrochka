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
      className="flex flex-col gap-md"
    >
      {list.map((r, i) => (
        // Имя может повториться или отсутствовать — ключ по месту в списке.
        <li key={`${i}-${r.name}`} className="flex flex-col gap-xxs" aria-hidden="true">
          {/* Узкое окно (зум 200 %) — сумма переносится под имя, а не раздвигает экран. */}
          {/* Редизайн 10.11.2026: имя и сумма; без мелких подписей рядом. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-md">
            <span className="min-w-0 truncate text-body">{name(r.name)}</span>
            {/* Число платежей — подсказкой и для диктора: на виду только сумма. */}
            <span className="text-body-strong tabular" title={t.cash.payments(r.count)}>
              {formatRub(BigInt(r.amountKop))}
            </span>
          </div>
          <div className="h-staff-bar overflow-hidden rounded-full bg-surface-2">
            <div
              className="bar-fill h-full rounded-full bg-brand"
              style={{ width: `${Math.max(r.fraction * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
