// «Варианты рассрочки» — список (E1.2; новый вид 11.11.2026, просьба владельца
// «удобнее, понятнее и новый дизайн»): обычно 1–3 варианта. Сверху — цена-пример,
// все карточки пересчитываются под неё. В карточке — плитка на каждый срок:
// платёж в месяц и наценка рядом (D-054), самый лёгкий платёж выделен.
// Добавить — плиткой «+ Новый вариант» в той же сетке. Пусто — одно действие
// «Создать вариант» с готовым «Основным».
import { formatRub, quoteAllTerms, quoteTariff, tariffFromKop } from "@rasrochka/core";
import { list, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { sectionById } from "@/access/sections";
import { type TariffDto, tariffsQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { AffixInput } from "@/components/ui/field";
import { ChevronRight, Plus, Tags } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { Tag } from "@/components/ui/tag";
import { productsWord } from "@/features/products/words";
import { NoAccess } from "@/features/sections/no-access";
import { useOrgWritable } from "@/features/shell/pending-org-notice";
import { cn } from "@/lib/utils";
import { useCanEditTariffs } from "./access";
import { formatPer100, parseRubles } from "./tariff-form";
import { monthsWord } from "./words";

const L = t.tariffs.list;
const EXAMPLE_PRICE_TEXT = "45 990";

export function TariffsPage() {
  const canEdit = useCanEditTariffs();
  // Магазин «только для чтения» (отклонён, приостановлен): смотреть можно, добавлять — нет.
  const writable = useOrgWritable();
  const tariffs = useQuery({ ...tariffsQueryOptions(), enabled: canEdit });
  const [priceText, setPriceText] = useState(EXAMPLE_PRICE_TEXT);
  if (!canEdit) return <NoAccess section={sectionById("tariffs")} />;

  // Пустое или неверное поле — карточки считают по прежнему примеру, а не пустеют.
  const typed = parseRubles(priceText);
  const price = BigInt(typed && typed > 0 ? typed : (parseRubles(EXAMPLE_PRICE_TEXT) ?? 0));
  const items = tariffs.data;
  return (
    <Page title={t.sections.tariffs.title} subtitle={L.lead}>
      {items === undefined ? (
        tariffs.isError ? (
          <ErrorState
            error={tariffs.error}
            onRetry={() => void tariffs.refetch()}
            retrying={tariffs.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : items.length === 0 ? (
        <StateCard
          icon={Tags}
          art="label"
          title={t.sections.tariffs.empty.title}
          action={
            writable ? (
              <Link to="/tariffs/new" className={buttonVariants({ variant: "primary" })}>
                {L.create}
              </Link>
            ) : null
          }
        >
          <p>{L.emptyText}</p>
        </StateCard>
      ) : (
        <div className="flex flex-col gap-lg">
          <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
            <Label htmlFor="tariffs-example" className="text-body text-mute">
              {L.examplePrice}
            </Label>
            <AffixInput
              id="tariffs-example"
              inputMode="numeric"
              autoComplete="off"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              suffix="₽"
              aria-describedby="tariffs-example-hint"
              className="w-40 rounded-full"
              inputClassName="tabular text-body-strong"
            />
            <span id="tariffs-example-hint" className="sr-only">
              {L.examplePriceHint}
            </span>
          </div>
          <ul className="grid gap-md lg:grid-cols-2">
            {items.map((tariff, i) => (
              <li
                key={tariff.id}
                className="row-rise min-w-0"
                style={{ ["--row" as string]: Math.min(i, 8) }}
              >
                <TariffCard tariff={tariff} price={price} />
              </li>
            ))}
            {writable ? (
              <li
                className="row-rise min-w-0"
                style={{ ["--row" as string]: Math.min(items.length, 8) }}
              >
                <Link
                  to="/tariffs/new"
                  className="flex h-full min-h-row-lg flex-col items-center justify-center gap-sm rounded-xl border-2 border-dashed border-hairline p-lg text-center text-mute outline-none transition-colors duration-(--duration-press) ease-premium hover:border-brand hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="grid size-icon-button place-items-center rounded-full bg-brand-soft text-brand-soft-ink">
                    <Plus className="size-icon-md" aria-hidden="true" />
                  </span>
                  <span className="text-body-strong text-ink">{L.addTitle}</span>
                  <span className="text-small">{L.addHint}</span>
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      )}
    </Page>
  );
}

/** Карточка варианта: название и метки, взнос и для каких товаров, плитки сроков. */
function TariffCard({ tariff, price }: { tariff: TariffDto; price: bigint }) {
  const terms = tariffFromKop(tariff);
  const options = quoteAllTerms(terms, price);
  const fits = options.flatMap((o) => (o.ok ? [o.quote] : []));
  const lightest = fits.reduce<bigint | null>(
    (min, q) => (min === null || q.regular < min ? q.regular : min),
    null,
  );
  const down = fits[0]?.down;
  const scope =
    tariff.appliesTo === "selected"
      ? L.forSelected(`${tariff.productCount} ${productsWord(tariff.productCount)}`)
      : L.forAll;
  return (
    <Link
      to="/tariffs/$tariffId"
      params={{ tariffId: tariff.id }}
      title={`${summary(tariff)}. ${example(tariff, price)}`}
      className={cn(
        "card group flex h-full min-w-0 flex-col gap-md p-lg outline-none transition-[background-color,transform] duration-(--duration-press) ease-premium hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand",
        !tariff.isActive && "opacity-70",
      )}
    >
      <span className="flex items-start gap-md">
        <span className="flex min-w-0 flex-1 flex-col gap-xxs">
          <span className="flex min-w-0 flex-wrap items-center gap-sm">
            <span className="text-heading wrap-break-word">{tariff.name}</span>
            {/* Метки — общим Tag (цикл 15), не своими пилюлями. */}
            {tariff.isActive ? null : <Tag tone="mute">{L.off}</Tag>}
            {tariff.appliesTo === "selected" ? <Tag tone="brand">{scope}</Tag> : null}
          </span>
          <span className="text-small text-mute tabular">
            {[
              tariff.allowZeroDown
                ? L.zeroDownShort
                : down !== undefined
                  ? L.downShort(formatRub(down))
                  : null,
              tariff.appliesTo === "all" ? L.forAll : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <ChevronRight
          className="size-icon-md shrink-0 text-mute transition-transform duration-(--duration-press) ease-premium group-hover:translate-x-xxs"
          aria-hidden="true"
        />
      </span>
      <span className="sr-only">
        {summary(tariff)}. {example(tariff, price)}
      </span>
      <span
        aria-hidden="true"
        className="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-term-tile),1fr))] gap-xs"
      >
        {options.map((o) =>
          o.ok ? (
            <span
              key={o.termMonths}
              title={L.tileSpoken(
                o.termMonths,
                formatRub(o.quote.regular),
                formatRub(o.quote.markup),
              )}
              className={cn(
                "flex min-w-0 flex-col gap-xxs rounded-lg px-md py-sm",
                o.quote.regular === lightest ? "bg-brand-soft" : "bg-surface-2",
              )}
            >
              <span
                className={cn(
                  "text-caption",
                  o.quote.regular === lightest ? "text-brand-soft-ink" : "text-mute",
                )}
              >
                {L.termChip(o.termMonths)}
                {o.quote.regular === lightest && fits.length > 1 ? ` · ${L.lightest}` : ""}
              </span>
              <span className="text-body-strong tabular whitespace-nowrap">
                {formatRub(o.quote.regular)}
              </span>
              <span className="text-caption text-mute tabular whitespace-nowrap">
                {L.tileMarkup(formatRub(o.quote.markup))}
              </span>
            </span>
          ) : (
            <span
              key={o.termMonths}
              title={L.tileNotFitSpoken(o.termMonths)}
              className="flex min-w-0 flex-col gap-xxs rounded-lg border border-dashed border-hairline px-md py-sm text-mute"
            >
              <span className="text-caption">{L.termChip(o.termMonths)}</span>
              <span className="text-small">{L.tileNotFit}</span>
            </span>
          ),
        )}
      </span>
    </Link>
  );
}

/** «Сроки: 3, 6, 10 и 12 мес · взнос от 20 ₽ с каждых 100 ₽». */
function summary(tariff: TariffDto): string {
  const terms = tariff.terms;
  const down = tariff.allowZeroDown ? L.zeroDown : L.downFrom(formatPer100(tariff.downMinBp));
  return L.summary(list(terms.map(String)), down);
}

/**
 * «Товар за 45 990 ₽ — от 4 000 ₽ в месяц на 12 месяцев при взносе 9 198 ₽,
 * наценка 11 038 ₽»: рядом с «от» — срок, взнос и наценка того же варианта (D-054).
 */
function example(tariff: TariffDto, price: bigint): string {
  const terms = tariffFromKop(tariff);
  const fits = quoteAllTerms(terms, price).flatMap((o) => (o.ok ? [o.quote] : []));
  const best = fits.reduce<(typeof fits)[number] | null>(
    (b, q) => (b === null || q.regular < b.regular ? q : b),
    null,
  );
  if (best === null) return L.exampleNotFit(formatRub(price));
  const q = quoteTariff(terms, { price, termMonths: best.termMonths, down: best.down });
  return L.example({
    price: formatRub(q.price),
    monthly: formatRub(q.regular),
    term: q.termMonths,
    months: monthsWord(q.termMonths),
    down: formatRub(q.down),
    markup: formatRub(q.markup),
  });
}
