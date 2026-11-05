// Изменить цену сразу у выбранных (этап 2): дороже или дешевле — на долю
// («10 %» — знак % в настройках магазина допустим, D-054) или на сумму, либо
// одна цена для всех. Направление выбирается словами, а не знаком «−»: у
// цифровой клавиатуры телефона минуса нет, и «−5» неочевидно. Пример до
// применения — на первом выбранном товаре, округление как на сервере (до
// рубля, не дешевле 1 ₽). Окно — системный <dialog>: фокус не уходит за
// него, Esc закрывает без изменений, после закрытия фокус — где был.
import { formatRub } from "@rasrochka/core";
import { MONEY, PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { BulkAction, ProductDto } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { parsePrice } from "./product-form";

type Direction = "up" | "down" | "set";
type Unit = "percent" | "rub";

const MIN = MONEY.minKop;
const MAX = MONEY.maxKop;
const clamp = (kop: number) => Math.min(MAX, Math.max(MIN, kop));

/** «10», «2,5» → bp (без знака); null — не число или 0. */
export function parsePercent(text: string): number | null {
  const value = text.replace(/[\s%]/g, "").replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(value)) return null;
  const bp = Math.round(Number(value) * 100);
  return bp > 0 ? bp : null;
}

/** «1 000» → копейки (целые рубли); null — не число или 0. */
function parseRubles(text: string): number | null {
  const value = text.replace(/[\s  ₽]/g, "");
  if (!/^\d{1,9}$/.test(value) || Number(value) === 0) return null;
  return Number(value) * 100;
}

/** Как сервер: round(price × (10000 + bp) / 10000 / 100) × 100, в границах. */
export function applyPercent(priceKop: number, bp: number): number {
  return clamp(Math.round((priceKop * (10_000 + bp)) / 1_000_000) * 100);
}

/** Действие и ошибка ввода (обе null — поле пустое). */
export function bulkPriceAction(
  direction: Direction,
  unit: Unit,
  text: string,
): { action: BulkAction | null; error: string | null } {
  if (text.trim() === "") return { action: null, error: null };
  if (direction === "set") {
    const price = parsePrice(text);
    return price === null
      ? { action: null, error: t.products.bulkPrice.errors.price }
      : { action: { kind: "price_set", priceKop: price }, error: null };
  }
  const sign = direction === "up" ? 1 : -1;
  if (unit === "percent") {
    const bp = parsePercent(text);
    if (bp === null) return { action: null, error: t.products.bulkPrice.errors.percent };
    if (direction === "down" && bp > PRODUCTS.bulkDownMaxBp) {
      return {
        action: null,
        error: t.products.bulkPrice.errors.downMax(PRODUCTS.bulkDownMaxBp / 100),
      };
    }
    if (bp > PRODUCTS.bulkUpMaxBp) {
      return { action: null, error: t.products.bulkPrice.errors.upMax(PRODUCTS.bulkUpMaxBp / 100) };
    }
    return { action: { kind: "price_percent", deltaBp: sign * bp }, error: null };
  }
  const kop = parseRubles(text);
  return kop === null
    ? { action: null, error: t.products.bulkPrice.errors.rub }
    : { action: { kind: "price_add", deltaKop: sign * kop }, error: null };
}

/** Цена после действия — как посчитает сервер. */
export function previewPrice(action: BulkAction, priceKop: number): number {
  switch (action.kind) {
    case "price_percent":
      return applyPercent(priceKop, action.deltaBp);
    case "price_add":
      return clamp(priceKop + action.deltaKop);
    case "price_set":
      return action.priceKop;
    default:
      return priceKop;
  }
}

const DIRECTIONS: Array<{ value: Direction; label: string }> = [
  { value: "up", label: t.products.bulkPrice.up },
  { value: "down", label: t.products.bulkPrice.down },
  { value: "set", label: t.products.bulkPrice.set },
];

export function BulkPriceDialog({
  count,
  sample,
  pending,
  error,
  onCancel,
  onApply,
}: {
  count: number;
  sample: ProductDto | undefined;
  pending: boolean;
  /** Ошибка сервера — в самом окне, а не под затемнением. */
  error: string | null;
  onCancel: () => void;
  onApply: (action: BulkAction) => void;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [direction, setDirection] = useState<Direction>("up");
  const [unit, setUnit] = useState<Unit>("percent");
  const [text, setText] = useState("");
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // В браузере — модальное окно поверх всего; без showModal (jsdom) — просто открыто.
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    field.current?.focus();
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
    };
  }, []);

  const { action, error: inputError } = bulkPriceAction(direction, unit, text);
  // Пока человек печатает «2,» — не ругаемся; после «Применить» — объясняем.
  const shownError = attempted ? inputError : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (action === null) {
      field.current?.focus();
      return;
    }
    if (!pending) onApply(action);
  };

  const fieldLabel =
    direction === "set"
      ? t.products.bulkPrice.fieldSet
      : unit === "percent"
        ? t.products.bulkPrice.fieldPercent
        : t.products.bulkPrice.fieldRub;
  const up = direction === "up";
  const hint =
    direction === "set"
      ? t.products.bulkPrice.hintSet
      : unit === "percent"
        ? t.products.bulkPrice.hintPercent(up)
        : t.products.bulkPrice.hintRub(up);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: щелчок по затемнению; с клавиатуры то же делает Esc (onCancel)
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        // Нажатие на затемнение вокруг окна — закрыть без изменений.
        if (event.target === dialog.current) onCancel();
      }}
      className="m-auto w-[calc(100%-2*var(--space-lg))] max-w-form rounded-lg bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-lg p-xl">
        <h2 id={titleId} className="text-heading">
          {t.products.bulkPrice.title(count)}
        </h2>
        <fieldset className="flex flex-wrap gap-sm">
          <legend className="sr-only">{t.products.bulkPrice.how}</legend>
          {DIRECTIONS.map((d) => (
            <Chip
              key={d.value}
              name="direction"
              checked={direction === d.value}
              onChange={() => {
                setDirection(d.value);
                setText("");
                setAttempted(false);
              }}
            >
              {d.label}
            </Chip>
          ))}
        </fieldset>
        <div className="flex flex-col gap-sm">
          <Label htmlFor="bulk-price">{fieldLabel}</Label>
          <div className="flex gap-sm">
            <Input
              ref={field}
              id="bulk-price"
              inputMode={direction !== "set" && unit === "percent" ? "decimal" : "numeric"}
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-invalid={shownError ? true : undefined}
              aria-describedby="bulk-price-hint"
              className="min-w-0 flex-1 tabular"
            />
            {direction !== "set" ? (
              <fieldset className="flex shrink-0 gap-xs">
                <legend className="sr-only">{t.products.bulkPrice.unitLegend}</legend>
                <Chip
                  name="unit"
                  checked={unit === "percent"}
                  onChange={() => setUnit("percent")}
                  label={t.products.bulkPrice.unitPercent}
                >
                  %
                </Chip>
                <Chip
                  name="unit"
                  checked={unit === "rub"}
                  onChange={() => setUnit("rub")}
                  label={t.products.bulkPrice.unitRub}
                >
                  ₽
                </Chip>
              </fieldset>
            ) : null}
          </div>
          <div id="bulk-price-hint">
            {shownError ? (
              <FormAlert live={false}>{shownError}</FormAlert>
            ) : (
              <p className="text-small text-mute">{hint}</p>
            )}
          </div>
        </div>
        {sample && action !== null ? (
          <p className="rounded-md bg-surface p-md text-small tabular" aria-live="polite">
            {t.products.bulkPrice.sample(
              sample.title,
              formatRub(BigInt(sample.priceKop)),
              formatRub(BigInt(previewPrice(action, sample.priceKop))),
            )}
          </p>
        ) : null}
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="flex flex-wrap justify-end gap-sm">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner /> : null}
            {pending ? t.products.bulkPrice.applying : t.products.bulkPrice.apply}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function Chip({
  name,
  checked,
  onChange,
  label,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  /** Для чтения с экрана, когда на чипе только знак. */
  label?: string;
  children: string;
}) {
  return (
    <label
      className={`flex h-touch min-w-touch cursor-pointer items-center justify-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
        checked
          ? "border-brand bg-brand-soft text-brand-soft-ink"
          : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
      }`}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        onChange={onChange}
        {...(label ? { "aria-label": label } : {})}
      />
      {children}
    </label>
  );
}
