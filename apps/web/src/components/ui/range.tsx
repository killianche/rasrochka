// Ползунок (калькулятор у прилавка): шаги 0…max, заполненная часть дорожки —
// цвет бренда. Нативный input range — клавиатура, диктор и касание работают
// из коробки; диктору — значение словами (valueText).
import { cn } from "@/lib/utils";

export function Range({
  id,
  value,
  max,
  onChange,
  valueText,
  label,
  describedBy,
  className,
}: {
  id?: string;
  /** Номер шага, 0…max. */
  value: number;
  max: number;
  onChange: (step: number) => void;
  /** «6 месяцев», «7 500 ₽» — для диктора. */
  valueText: string;
  label: string;
  describedBy?: string | undefined;
  className?: string;
}) {
  const fill = max === 0 ? 0 : (value / max) * 100;
  return (
    <input
      id={id}
      type="range"
      min={0}
      max={max}
      step={1}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={label}
      aria-valuetext={valueText}
      aria-describedby={describedBy}
      className={cn("range", className)}
      style={{ ["--fill" as string]: `${fill}%` }}
    />
  );
}
