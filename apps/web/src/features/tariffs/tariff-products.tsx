// Особые условия «только для выбранных товаров» (этап 5, D-053, D-068): у
// выбранных товаров считаются только эти условия — общие к ним не
// применяются. Товары ищутся по названию, артикулу или штрихкоду. Товар,
// чья цена вне границ этих условий, помечается: рассрочки у него не будет.
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { productsQueryOptions, type TariffProduct } from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormAlert, failureText } from "@/features/auth/form-alert";

export function TariffProducts({
  value,
  onChange,
  error,
  priceMinKop,
  priceMaxKop,
}: {
  value: TariffProduct[];
  onChange: (next: TariffProduct[]) => void;
  error?: string | undefined;
  /** Границы цены условий — товар вне них останется без рассрочки (D-068). */
  priceMinKop: number | null;
  priceMaxKop: number | null;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(timer);
  }, [q]);
  const enabled = debounced.length >= 2;
  const found = useInfiniteQuery({ ...productsQueryOptions(debounced, "all"), enabled });
  const chosen = useMemo(() => new Set(value.map((p) => p.id)), [value]);
  const all = useMemo(
    () => (enabled ? (found.data?.pages[0]?.items ?? []) : []),
    [enabled, found.data],
  );
  const items = useMemo(() => all.filter((p) => !chosen.has(p.id)).slice(0, 8), [all, chosen]);
  const outside = (kop: number) =>
    (priceMinKop !== null && kop < priceMinKop) || (priceMaxKop !== null && kop > priceMaxKop);
  const add = (p: { id: string; title: string; sku: string; priceKop: number }) => {
    onChange([...value, { id: p.id, title: p.title, sku: p.sku, priceKop: p.priceKop }]);
    // Добавили — поиск с начала: следующий товар ищут заново.
    setQ("");
  };

  let results: React.ReactNode = null;
  if (q.trim().length === 1) {
    results = <p className="text-small text-mute">{t.tariffs.products.typeMore}</p>;
  } else if (enabled) {
    if (found.isError) {
      results = (
        <div className="flex flex-wrap items-center gap-md">
          <FormAlert>{failureText(found.error, 0) ?? t.tariffs.products.searchFailed}</FormAlert>
          <Button type="button" variant="soft" onClick={() => void found.refetch()}>
            {t.common.retry}
          </Button>
        </div>
      );
    } else if (found.isFetching && all.length === 0) {
      results = <Spinner />;
    } else if (items.length === 0) {
      results = (
        <p className="text-small text-mute">
          {all.length > 0 ? t.tariffs.products.allChosen : t.tariffs.products.notFound}
        </p>
      );
    } else {
      results = (
        <ul className="flex flex-col" aria-label={t.tariffs.products.found}>
          {items.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => add(p)}
                className="flex min-h-touch w-full cursor-pointer items-center gap-md rounded-md px-md py-xs text-left hover:bg-surface-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Plus className="size-icon-md shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-body">{p.title}</span>
                <span className="shrink-0 text-small text-mute tabular">
                  {formatRub(BigInt(p.priceKop))}
                </span>
                <span className="sr-only">{t.tariffs.products.addSr}</span>
              </button>
            </li>
          ))}
        </ul>
      );
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <p className="text-small text-mute">{t.tariffs.products.lead}</p>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
          aria-hidden="true"
        />
        <Input
          id="products"
          type="search"
          aria-label={t.tariffs.products.searchLabel}
          placeholder={t.tariffs.products.searchPlaceholder}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="tariff-products-message"
          className="pl-xxxl"
        />
      </div>
      {results}
      <div className="flex flex-col gap-xs">
        <div id="tariff-products-message">
          {error ? (
            <FormAlert>{error}</FormAlert>
          ) : (
            <p className="text-small-strong" role="status">
              {value.length === 0
                ? t.tariffs.products.noneChosen
                : t.tariffs.products.chosenCount(value.length)}
            </p>
          )}
        </div>
        {value.length > 0 ? (
          <ul
            className="flex flex-col divide-y divide-hairline rounded-md bg-canvas"
            aria-label={t.tariffs.products.chosen}
          >
            {value.map((p) => (
              <li key={p.id} className="flex items-center gap-md px-md py-xs">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body">{p.title}</span>
                  <span className="text-small text-mute tabular">
                    {p.sku ? `${t.common.fields.skuShort} ${p.sku} · ` : ""}
                    {formatRub(BigInt(p.priceKop))}
                  </span>
                  {outside(p.priceKop) ? (
                    <span className="text-small text-danger-ink">
                      {t.tariffs.products.outsidePrice}
                    </span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t.tariffs.products.remove(p.title)}
                  onClick={() => onChange(value.filter((x) => x.id !== p.id))}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
