// «Условия рассрочки» — список (E1.2, раскадровка prototype/catalog/terms):
// обычно 1–3 варианта. Пусто — одно действие «Создать условия» с готовыми
// «Основными». У каждого варианта — честный пример: цена, платёж, срок и
// наценка рядом (D-054).
import { formatRub, lowestMonthly, quoteTariff, tariffFromKop } from "@rasrochka/core";
import { list, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { sectionById } from "@/access/sections";
import { type TariffDto, tariffsQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { ChevronRight, Plus, Tags } from "@/components/ui/icons";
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
    <Page title={t.sections.tariffs.title}>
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
          title={t.sections.tariffs.empty.title}
          action={
            writable ? (
              <Link to="/tariffs/new" className={buttonVariants({ variant: "primary" })}>
                {t.tariffs.list.create}
              </Link>
            ) : null
          }
        >
          <p>{t.tariffs.list.emptyText}</p>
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
                          {t.tariffs.list.off}
                        </span>
                      )}
                      {tariff.appliesTo === "selected" ? (
                        <span className="rounded-full bg-canvas px-sm py-xxs text-caption text-mute">
                          {t.tariffs.list.forSelected(
                            `${tariff.productCount} ${productsWord(tariff.productCount)}`,
                          )}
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
              {t.tariffs.list.add}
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
  const down = tariff.allowZeroDown
    ? t.tariffs.list.zeroDown
    : t.tariffs.list.downFrom(formatPer100(tariff.downMinBp));
  return t.tariffs.list.summary(list(terms.map(String)), down);
}

/**
 * «Товар за 45 990 ₽ — от 4 000 ₽ в месяц на 12 месяцев при взносе 9 198 ₽,
 * наценка 11 038 ₽»: рядом с «от» — срок, взнос и наценка того же варианта (D-054).
 */
function example(tariff: TariffDto): string {
  const terms = tariffFromKop(tariff);
  const best = lowestMonthly(terms, EXAMPLE_PRICE_KOP);
  if (best === null) return t.tariffs.list.exampleNotFit;
  const q = quoteTariff(terms, {
    price: EXAMPLE_PRICE_KOP,
    termMonths: best.termMonths,
    down: best.down,
  });
  return t.tariffs.list.example({
    price: formatRub(q.price),
    monthly: formatRub(q.regular),
    term: q.termMonths,
    months: monthsWord(q.termMonths),
    down: formatRub(q.down),
    markup: formatRub(q.markup),
  });
}
