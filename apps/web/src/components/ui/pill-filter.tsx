// Пилюли-фильтр над списком (цикл 12 «Клиенты», цикл 13 «Договоры»): один
// выбор из нескольких, у каждой — счётчик. Радиокнопки спрятаны, подпись для
// диктора — legend. Одна форма на все списки: поменять вид — здесь.
import type { ReactNode } from "react";
import { useId } from "react";
import { Radio } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export const PILL_CHIP =
  "flex min-h-touch cursor-pointer items-center gap-xs rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand";
export const PILL_ON = "border-brand bg-brand-soft text-brand-soft-ink";
export const PILL_OFF = "border-hairline bg-surface text-ink hover:bg-surface-pressed";

export function PillFilter<K extends string>({
  legend,
  options,
  value,
  onChange,
  children,
}: {
  legend: string;
  options: readonly { key: K; label: ReactNode; count?: number }[];
  value: K;
  onChange: (key: K) => void;
  /** Ещё пилюли в той же строке (например, «Сначала трудные»). */
  children?: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap items-center gap-sm">
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <label key={o.key} className={cn(PILL_CHIP, on ? PILL_ON : PILL_OFF)}>
            <Radio name={name} className="sr-only" checked={on} onChange={() => onChange(o.key)} />
            {o.label}
            {o.count === undefined ? null : <span className="tabular text-mute">{o.count}</span>}
          </label>
        );
      })}
      {children}
    </fieldset>
  );
}
