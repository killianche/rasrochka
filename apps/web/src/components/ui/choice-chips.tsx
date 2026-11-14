// Выбор одного из немногих вариантов «чипами» (радиокнопки в рамке, от 44 px):
// способ оплаты, «весь товар / уменьшить цену», причина операции. Одна разметка
// на кабинет — подпись группы, выбранный — фирменной заливкой.
import { useId } from "react";
import { Radio } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export function ChoiceChips<T extends string>({
  legend,
  value,
  options,
  onChange,
  className,
}: {
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-xs", className)}>
      <legend className="mb-xs text-body-strong">{legend}</legend>
      <div className="flex flex-wrap gap-sm">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-touch cursor-pointer items-center gap-sm rounded-chip border border-hairline bg-surface px-lg has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-soft-ink"
          >
            <Radio
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="size-icon-sm shrink-0"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
