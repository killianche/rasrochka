// Сегмент на 2–3 варианта (редизайн 10.11.2026, §4): дорожка surface-2,
// выбранный — белый с тенью и счётчиком. Радиокнопки спрятаны, подпись для
// диктора — legend; стрелки переключают, как у системных радиогрупп. При
// крупном шрифте варианты переносятся строками, а не уезжают вбок.
import type { ReactNode } from "react";
import { useId } from "react";
import { Radio } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { Count } from "./count";

export function Segmented<K extends string>({
  legend,
  options,
  value,
  onChange,
  className,
}: {
  legend: string;
  options: readonly { key: K; label: ReactNode; count?: number; danger?: boolean }[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset
      className={cn(
        "m-0 flex min-w-0 flex-wrap gap-xxs rounded-control border-0 bg-surface-2 p-xxs",
        className,
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <label
            key={o.key}
            className={cn(
              "flex min-h-touch min-w-0 flex-1 cursor-pointer items-center justify-center gap-xs rounded-md px-lg text-small-strong",
              "transition-[background-color,color,box-shadow] duration-(--duration-press) ease-premium has-focus-visible:ring-2 has-focus-visible:ring-brand",
              on ? "bg-surface text-ink shadow-raised" : "text-mute hover:text-ink",
            )}
          >
            <Radio name={name} className="sr-only" checked={on} onChange={() => onChange(o.key)} />
            {o.count === undefined || typeof o.label !== "string" ? (
              <span className="min-w-0 wrap-break-word">{o.label}</span>
            ) : (
              <>
                {/* Диктор слышит «Все · 20», как у прежних пилюль; глазу — слово и бейдж. */}
                <span className="sr-only">{`${o.label} · ${o.count}`}</span>
                <span aria-hidden="true" className="min-w-0 wrap-break-word">
                  {o.label}
                </span>
                <span aria-hidden="true">
                  <Count value={o.count} tone={o.danger && o.count > 0 ? "danger" : "neutral"} />
                </span>
              </>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
