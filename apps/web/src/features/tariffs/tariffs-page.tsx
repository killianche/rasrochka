// «Условия рассрочки» — список (E1.2, раскадровка prototype/catalog/terms):
// обычно 1–3 варианта. Пусто — одно действие «Создать условия» с готовыми
// «Основными». У каждого варианта — честный пример: цена, платёж, срок и
// наценка рядом (D-054).
import { formatRub, lowestMonthly, quoteTariff, tariffFromKop } from "@rasrochka/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Plus, Tags } from "lucide-react";
import { sectionById } from "@/access/sections";
import { type TariffDto, tariffsQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { productsWord } from "@/features/products/words";
import { NoAccess } from "@/features/sections/no-access";
import { useOrgWritable } from "@/features/shell/pending-org-notice";
import { useCanEditTariffs } from "./access";
import { formatPer100, parseRubles } from "./tariff-form";
import { monthsWord } from "./words";

const EXAMPLE_PRICE_KOP = BigInt(parseRubles("45 990") ?? 0);

export function TariffsPage() {
  const canEdit = useCanEditTariffs();
  // Магазин «только для чтения» (отклонён, приостановлен): смотреть можно, добавлять — нет.
  const writable = useOrgWritable();
  const tariffs = useQuery({ ...tariffsQueryOptions(), enabled: canEdit });
  if (!canEdit) return <NoAccess section={sectionById("tariffs")} />;

  const items = tariffs.data;
  return (
    <Page title="Условия рассрочки">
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
          title="Условий пока нет"
          action={
            writable ? (
              <Link to="/tariffs/new" className={buttonVariants({ variant: "primary" })}>
                Создать условия
              </Link>
            ) : null
          }
        >
          <p>
            Задайте сроки и наценку один раз — платёж в месяц для любого товара посчитается сам. Мы
            уже заполнили обычные условия, останется проверить.
          </p>
        </StateCard>
      ) : (
        <div className="flex flex-col gap-lg">
          <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
            {items.map((tariff) => (
              <li key={tariff.id} className="border-b border-hairline last:border-b-0">
                <Link
                  to="/tariffs/$tariffId"
                  params={{ tariffId: tariff.id }}
                  className="flex min-h-row items-center gap-md px-xl py-lg hover:bg-surface-pressed"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                    <span className="flex flex-wrap items-center gap-sm">
                      <span className="text-body-strong">{tariff.name}</span>
                      {tariff.isActive ? null : (
                        <span className="rounded-full bg-canvas px-sm py-xxs text-caption text-mute">
                          Выключены
                        </span>
                      )}
                      {tariff.appliesTo === "selected" ? (
                        <span className="rounded-full bg-canvas px-sm py-xxs text-caption text-mute">
                          Для выбранных: {tariff.productCount} {productsWord(tariff.productCount)}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-small text-mute">{summary(tariff)}</span>
                    <span className="text-small tabular">{example(tariff)}</span>
                  </span>
                  <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {writable ? (
            <Link to="/tariffs/new" className={`${buttonVariants({ variant: "soft" })} self-start`}>
              <Plus aria-hidden="true" />
              Добавить условия
            </Link>
          ) : null}
        </div>
      )}
    </Page>
  );
}

/** «Сроки: 3, 6, 10 и 12 мес · взнос от 20 ₽ с каждых 100 ₽». */
function summary(tariff: TariffDto): string {
  const terms = tariff.terms;
  const list =
    terms.length === 1
      ? String(terms[0])
      : `${terms.slice(0, -1).join(", ")} и ${terms[terms.length - 1]}`;
  const down = tariff.allowZeroDown
    ? "можно без взноса"
    : `взнос от ${formatPer100(tariff.downMinBp)} ₽ с каждых 100 ₽`;
  return `Сроки: ${list} мес · ${down}`;
}

/**
 * «Товар за 45 990 ₽ — от 4 000 ₽ в месяц на 12 месяцев при взносе 9 198 ₽,
 * наценка 11 038 ₽»: рядом с «от» — срок, взнос и наценка того же варианта (D-054).
 */
function example(tariff: TariffDto): string {
  const t = tariffFromKop(tariff);
  const best = lowestMonthly(t, EXAMPLE_PRICE_KOP);
  if (best === null) return "Товар за 45 990 ₽ под эти условия не подходит по цене";
  const q = quoteTariff(t, {
    price: EXAMPLE_PRICE_KOP,
    termMonths: best.termMonths,
    down: best.down,
  });
  return `Товар за ${formatRub(q.price)} — от ${formatRub(q.regular)} в месяц на ${q.termMonths} ${monthsWord(q.termMonths)} при взносе ${formatRub(q.down)}, наценка ${formatRub(q.markup)}`;
}
