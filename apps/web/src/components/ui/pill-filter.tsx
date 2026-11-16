// Пилюли-фильтр над списком (цикл 12 «Клиенты», цикл 13 «Договоры»): один
// выбор из нескольких, у каждой — счётчик. Радиокнопки спрятаны, подпись для
// диктора — legend. Одна форма на все списки: поменять вид — здесь.
import type { ReactNode } from "react";
import { useId } from "react";
import { Radio } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export const PILL_CHIP =
  "flex min-h-touch cursor-pointer items-center gap-xs rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand";
// Выбранная — сплошная фирменная заливка (владелец, 16.11.2026: чёрная обводка с серой
// заливкой «не очень красиво»): в «Сейфе · день» графит с белым текстом.
export const PILL_ON = "border-brand bg-brand text-on-brand";
export const PILL_OFF = "border-hairline bg-surface text-ink hover:bg-surface-pressed";

export function PillFilter<K extends string>({
  legend,
  options,
  value,
  onChange,
  children,
  row = false,
}: {
  legend: string;
  options: readonly { key: K; label: ReactNode; count?: number }[];
  value: K;
  onChange: (key: K) => void;
  /** Ещё пилюли в той же строке (например, «Сначала трудные»). */
  children?: ReactNode;
  /** Одной строкой с прокруткой вбок, без переноса (5б «Сейфа», «Покупатели»). */
  row?: boolean;
}) {
  const name = useId();
  return (
    <fieldset
      className={cn(
        // min-w-0: fieldset по умолчанию шире ряда (min-content) — прокрутка не срабатывала
        // и страница на телефоне ехала вбок.
        "flex min-w-0 items-center gap-sm",
        row ? "-mx-xxs flex-nowrap overflow-x-auto px-xxs pb-xxs [&>label]:shrink-0" : "flex-wrap",
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <label key={o.key} className={cn(PILL_CHIP, on ? PILL_ON : PILL_OFF)}>
            <Radio name={name} className="sr-only" checked={on} onChange={() => onChange(o.key)} />
            {o.label}
            {o.count === undefined ? null : (
              <span className={cn("tabular", on ? "opacity-70" : "text-mute")}>{o.count}</span>
            )}
          </label>
        );
      })}
      {children}
    </fieldset>
  );
}
