// Ползунки калькулятора: срок — по шагам из условий магазина (3, 6, 10, 12…),
// взнос — от наименьшего до наибольшего круглыми шагами, точную сумму можно
// вписать в поле рядом. Платёж над ними пересчитывается сразу.
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { Input } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Range } from "@/components/ui/range";
import { FormAlert } from "@/features/auth/form-alert";
import { rubles } from "@/features/products/product-form";
import { monthsWord } from "@/features/tariffs/words";
import { parseDown } from "./fields";

/** Подписи под дорожкой срока — все, пока помещаются; иначе только края. */
const TICKS_MAX = 7;

export function TermSlider({
  terms,
  value,
  onChange,
}: {
  /** Сроки по возрастанию. */
  terms: number[];
  value: number;
  onChange: (term: number) => void;
}) {
  const index = Math.max(0, terms.indexOf(value));
  const text = `${value} ${monthsWord(value)}`;
  const ticks =
    terms.length <= TICKS_MAX ? terms : [terms[0] as number, terms[terms.length - 1] as number];
  return (
    <div className="flex flex-col gap-xs">
      <div className="flex items-baseline justify-between gap-md">
        <span className="text-small-strong">{t.domain.installment.term}</span>
        <span className="text-body-strong tabular">{text}</span>
      </div>
      {terms.length > 1 ? (
        <>
          <Range
            value={index}
            max={terms.length - 1}
            onChange={(step) => onChange(terms[step] as number)}
            label={t.domain.installment.term}
            valueText={text}
          />
          {/* Метки стоят под центром бегунка: поля по половине бегунка. */}
          <div
            aria-hidden="true"
            className="flex justify-between text-caption text-mute tabular"
            style={{ paddingInline: "calc(var(--size-mark) / 2)" }}
          >
            {ticks.map((term) => (
              <span key={term} className="flex w-0 justify-center">
                {term}
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Шаг ползунка взноса — круглый, чтобы на дорожке было не больше ~150 положений. */
const DOWN_STEPS: readonly bigint[] = [10_000n, 50_000n, 100_000n, 500_000n, 1_000_000n];
const DOWN_POSITIONS = 150n;

/** Положения взноса: наименьший, круглые суммы между, наибольший (копейки). */
export function downStops(minDown: bigint, maxDown: bigint): bigint[] {
  if (maxDown <= minDown) return [minDown];
  const span = maxDown - minDown;
  const step = DOWN_STEPS.find((s) => span / s <= DOWN_POSITIONS) ?? (DOWN_STEPS.at(-1) as bigint);
  const stops = [minDown];
  for (let kop = (minDown / step + 1n) * step; kop < maxDown; kop += step) stops.push(kop);
  stops.push(maxDown);
  return stops;
}

/** Ближайшее положение к сумме. */
function nearest(stops: bigint[], kop: bigint): number {
  let best = 0;
  for (let i = 1; i < stops.length; i++) {
    const d = (x: bigint) => (x < 0n ? -x : x);
    if (d((stops[i] as bigint) - kop) < d((stops[best] as bigint) - kop)) best = i;
  }
  return best;
}

export function DownSlider({
  value,
  onChange,
  error,
  minDown,
  maxDown,
}: {
  /** Текст поля: пусто — наименьший взнос. */
  value: string;
  onChange: (text: string) => void;
  error: string | null;
  minDown: bigint;
  maxDown: bigint;
}) {
  const stops = downStops(minDown, maxDown);
  const typed = parseDown(value);
  const current = value.trim() === "" || typed === null ? minDown : BigInt(typed);
  const index = nearest(stops, current);
  return (
    <div className="flex flex-col gap-xs">
      <div className="flex items-center justify-between gap-md">
        <Label htmlFor="calc-down">{t.calculator.down.label}</Label>
        <Input
          id="calc-down"
          inputMode="numeric"
          autoComplete="off"
          placeholder={rubles(Number(minDown))}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "calc-down-hint" : undefined}
          className="w-product-price-field text-right tabular"
        />
      </div>
      {stops.length > 1 ? (
        <>
          <Range
            value={index}
            max={stops.length - 1}
            onChange={(step) => onChange(step === 0 ? "" : rubles(Number(stops[step])))}
            label={t.calculator.down.slider}
            // Вписан взнос между шагами — диктор слышит его, а не ближайший шаг.
            valueText={formatRub(
              current >= minDown && current <= maxDown ? current : (stops[index] as bigint),
            )}
            describedBy={error ? "calc-down-hint" : undefined}
          />
          <div aria-hidden="true" className="flex justify-between text-caption text-mute tabular">
            <span>{formatRub(minDown)}</span>
            <span>{formatRub(maxDown)}</span>
          </div>
        </>
      ) : null}
      {error ? (
        <div id="calc-down-hint">
          <FormAlert live={false}>{error}</FormAlert>
        </div>
      ) : null}
    </div>
  );
}
