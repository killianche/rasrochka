// Поля выбора условий — общие для калькулятора и мастера договора (E1.4):
// условия и срок кнопками, первый взнос с подсказками, поиск товара в каталоге.
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { type ProductDto, productsQueryOptions } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { rubles } from "@/features/products/product-form";

/** Взнос: целые рубли, 0 — тоже число (условия без взноса). */
export function parseDown(text: string): number | null {
  const digits = text.replace(/[\s\u00a0\u202f₽]/g, "");
  return /^\d{1,9}$/.test(digits) ? Number(digits) * 100 : null;
}

export function Chips({
  legend,
  items,
  value,
  onChange,
}: {
  legend: string;
  items: Array<{ key: string; label: string; sub?: string }>;
  value: string;
  onChange: (key: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-sm">
      <legend className="mb-sm text-small-strong">{legend}</legend>
      <div className="flex flex-wrap gap-sm">
        {items.map((item) => (
          <label
            key={item.key}
            className={`flex min-h-touch cursor-pointer flex-col items-center justify-center rounded-lg border px-lg py-xs text-center has-focus-visible:ring-2 has-focus-visible:ring-brand ${
              value === item.key
                ? "border-brand bg-brand-soft text-brand-soft-ink"
                : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === item.key}
              onChange={() => onChange(item.key)}
            />
            <span className="text-small-strong">{item.label}</span>
            {item.sub ? <span className="text-caption tabular opacity-80">{item.sub}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DownField({
  value,
  onChange,
  error,
  minDown,
  maxDown,
  price,
}: {
  value: string;
  onChange: (text: string) => void;
  error: string | null;
  minDown: bigint;
  maxDown: bigint;
  price: bigint;
}) {
  // Подсказки взноса: наименьший, 30 % и 50 % цены (до рубля вверх), в границах условий.
  const share = (bp: bigint) => (((price * bp) / 10_000n + 99n) / 100n) * 100n;
  const hints = [
    { label: t.calculator.down.smallest(formatRub(minDown)), kop: minDown },
    { label: "30 %", kop: share(3000n) },
    { label: "50 %", kop: share(5000n) },
  ].filter(
    (h, i, all) =>
      h.kop >= minDown && h.kop <= maxDown && all.findIndex((x) => x.kop === h.kop) === i,
  );
  return (
    <div className="flex flex-col gap-sm">
      <Label htmlFor="calc-down">{t.calculator.down.label}</Label>
      <Input
        id="calc-down"
        inputMode="numeric"
        autoComplete="off"
        placeholder={rubles(Number(minDown))}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby="calc-down-hint"
        className="tabular"
      />
      <div className="flex flex-wrap gap-xs">
        {hints.map((h) => (
          <Button
            key={h.label}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={
              h.kop === minDown ? value.trim() === "" : parseDown(value) === Number(h.kop)
            }
            onClick={() => onChange(h.kop === minDown ? "" : rubles(Number(h.kop)))}
          >
            {h.label}
          </Button>
        ))}
      </div>
      <div id="calc-down-hint">
        {error ? (
          <FormAlert live={false}>{error}</FormAlert>
        ) : (
          <p className="text-small text-mute tabular">
            {t.calculator.down.hint(formatRub(minDown), formatRub(maxDown))}
          </p>
        )}
      </div>
    </div>
  );
}

/** Найти товар: название, артикул или штрихкод; Enter — первый найденный. */
export function ProductPicker({
  product,
  onPick,
  onClear,
}: {
  product: ProductDto | null;
  onPick: (p: ProductDto) => void;
  onClear: () => void;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(timer);
  }, [q]);
  const enabled = debounced.length >= 2;
  const found = useInfiniteQuery({ ...productsQueryOptions(debounced, "active"), enabled });
  const items = useMemo(
    () => (enabled ? (found.data?.pages[0]?.items ?? []).slice(0, 6) : []),
    [enabled, found.data],
  );
  if (product) {
    return (
      <div className="flex items-center gap-md rounded-md bg-canvas px-lg py-sm">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-strong">{product.title}</span>
          <span className="text-small text-mute tabular">
            {t.common.fields.skuShort} {product.sku} · {formatRub(BigInt(product.priceKop))}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t.calculator.picker.remove}
          onClick={onClear}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    );
  }
  const pick = (p: ProductDto) => {
    onPick(p);
    setQ("");
  };
  return (
    <div className="flex flex-col gap-sm">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label={t.calculator.picker.search}
          placeholder={t.calculator.picker.placeholder}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && items[0]) {
              e.preventDefault();
              pick(items[0]);
            }
          }}
          className="pl-xxxl"
        />
      </div>
      {enabled ? (
        found.isFetching && items.length === 0 ? (
          <Spinner />
        ) : items.length === 0 ? (
          <p className="text-small text-mute">{t.calculator.picker.notFound}</p>
        ) : (
          <ul className="flex flex-col" aria-label={t.calculator.picker.found}>
            {items.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pick(p)}
                  className="flex min-h-touch w-full cursor-pointer items-center justify-between gap-md rounded-md px-md py-xs text-left hover:bg-surface-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="min-w-0 truncate text-body">{p.title}</span>
                  <span className="shrink-0 text-small text-mute tabular">
                    {formatRub(BigInt(p.priceKop))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
