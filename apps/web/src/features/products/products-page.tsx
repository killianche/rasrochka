// «Товары» (этап 2 плана каталога; 11.11.2026 — карточки, как витрина Ozon):
// поиск (в фокусе сразу; точный артикул или штрихкод + Enter открывает товар —
// так работает и сканер), простые фильтры, «от X ₽/мес» по условиям магазина,
// правка цены прямо на карточке или в строке с «Отменить», выбор нескольких →
// одно действие. Вид — карточками (по умолчанию) или списком (рисуются только
// видимые строки), выбор запоминается на этом компьютере. Первая карточка
// сетки — «+ Добавить товар»: быстрое окно (фото, название, цена). Excel и
// фото — в одном меню «Загрузить». Кассир и наблюдатель — только смотрят.
import { formatRub, groupDigits } from "@rasrochka/core";
import { MONEY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCan, useRoleCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type BulkAction,
  bulkUpdateProducts,
  downloadExport,
  downloadTemplate,
  importsQueryOptions,
  invalidateProductCards,
  invalidateProducts,
  type ProductDto,
  type ProductFilter,
  patchProductInLists,
  productsQueryOptions,
  setProductPrice,
  type TariffDto,
  tariffsQueryOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox, Input, Radio, SearchInput } from "@/components/ui/field";
import {
  ChevronDown,
  LayoutGrid,
  LayoutList,
  ListChecks,
  Package,
  Plus,
  Search,
  Upload,
  X,
} from "@/components/ui/icons";
import { ProductCard, ProductLine } from "@/components/ui/product-tile";
import { Segmented } from "@/components/ui/segmented";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";
import { BulkPriceDialog } from "./bulk-price-dialog";
import { type FromPayment, fromPayment } from "./from-payment";
import { parsePrice, rubles } from "./product-form";
import { QuickAddDialog } from "./quick-add-dialog";

const FILTERS: Array<{ value: ProductFilter; label: string }> = [
  { value: "all", label: t.products.filter.all },
  { value: "active", label: t.products.filter.active },
  { value: "hidden", label: t.products.filter.hidden },
  { value: "no_photo", label: t.products.filter.noPhoto },
  { value: "archived", label: t.products.filter.archived },
];

/** Пустой фильтр без поиска — своими словами, а не «проверьте написание». */
const EMPTY_FILTER: Record<Exclude<ProductFilter, "all">, { title: string; text: string }> = {
  active: t.products.emptyFilter.active,
  hidden: t.products.emptyFilter.hidden,
  no_photo: t.products.emptyFilter.noPhoto,
  archived: t.products.emptyFilter.archived,
};

export const STOCK_OPTIONS: Array<{ value: ProductDto["stockStatus"]; label: string }> = [
  { value: "in_stock", label: t.products.stock.inStock },
  { value: "on_order", label: t.products.stock.onOrder },
  { value: "out", label: t.products.stock.out },
];

type View = "cards" | "list";
/** Вид списка запоминается на этом компьютере. */
const VIEW_KEY = "rasrochka:products-view";

function readView(): View {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

function useView(): [View, (next: View) => void] {
  const [view, setView] = useState<View>(readView);
  return [
    view,
    (next) => {
      setView(next);
      try {
        window.localStorage.setItem(VIEW_KEY, next);
      } catch {
        // Хранилище недоступно (частный режим) — вид держится до ухода со страницы.
      }
    },
  ];
}

/** Карточки появляются ступенькой; дальше двенадцатой — без задержки длиннее. */
const STEP_MAX = 12;

/** Оценка высоты строки; настоящая меряется (крупный шрифт, узкий экран). */
const ROW_ESTIMATE = 80;
/** Сколько держится «Сохранено · Отменить». */
const NOTICE_MS = 10_000;

/** Владелец и продавец меняют товары; остальные — смотрят. */
/** Менять товары: владелец и продавец, и магазин не «только для чтения» (D-070). */
export function useCanEditProducts(): boolean {
  return useCan("products.edit");
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** Условия рассрочки для «от X»: ещё грузятся, не загрузились или есть. */
type Pricing = { state: "loading" } | { state: "error" } | { state: "ready"; tariffs: TariffDto[] };

/** Что было сделано — внизу на 10 с, с «Отменить», если отменить можно. */
interface Notice {
  text: string;
  undo?: () => Promise<void>;
}

/** Точное совпадение артикула или штрихкода; иначе единственный найденный. */
function exactMatch(items: ProductDto[], needle: string): ProductDto | undefined {
  const lower = needle.toLowerCase();
  return (
    items.find((p) => p.sku.toLowerCase() === lower || p.barcode === needle) ??
    (items.length === 1 ? items[0] : undefined)
  );
}

export function ProductsPage() {
  const canEdit = useCanEditProducts();
  const canImport = useRoleCan("products.import");
  const canSetupTariffs = useRoleCan("tariffs.manage");
  const navigate = useNavigate();
  const [view, setView] = useView();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 150);
  const [filter, setFilter] = useState<ProductFilter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Режим выбора на карточках: флажки видны всегда, нажатие на карточку выбирает. */
  const [selecting, setSelecting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [openWhenFound, setOpenWhenFound] = useState<string | null>(null);
  const list = useInfiniteQuery(productsQueryOptions(q, filter));
  const tariffs = useQuery(tariffsQueryOptions());
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const pricing: Pricing = tariffs.data
    ? { state: "ready", tariffs: tariffs.data }
    : tariffs.isError
      ? { state: "error" }
      : { state: "loading" };
  const noTariffs = tariffs.data !== undefined && !tariffs.data.some((tariff) => tariff.isActive);
  const selectMode = canEdit && (selecting || selected.size > 0);

  // Выбор — только среди видимых: сменили поиск или фильтр — выбор сбрасывается.
  const scope = `${q}|${filter}`;
  const [selectedScope, setSelectedScope] = useState(scope);
  if (selectedScope !== scope) {
    setSelectedScope(scope);
    setSelected(new Set());
  }

  // Enter в поиске (или сканер штрихкода): когда пришёл ответ на этот же
  // запрос — открыть точное совпадение.
  useEffect(() => {
    if (openWhenFound === null || q !== openWhenFound || list.isFetching) return;
    setOpenWhenFound(null);
    const hit = exactMatch(items, openWhenFound);
    if (hit) void navigate({ to: "/products/$productId", params: { productId: hit.id } });
  }, [openWhenFound, q, list.isFetching, items, navigate]);

  const first = list.data === undefined;
  const nothingAtAll = !first && items.length === 0 && q === "" && filter === "all";
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const more = {
    hasMore: list.hasNextPage,
    loadMore: () => void list.fetchNextPage(),
    loadingMore: list.isFetchingNextPage,
    loadMoreError: list.isFetchNextPageError ? list.error : null,
  };

  return (
    <Page title={t.sections.products.title}>
      <div className="flex flex-col gap-lg">
        {/* Действия — строкой сверху, поиск — во всю ширину: поле не сжимается кнопками. */}
        <div className="flex flex-wrap items-center gap-sm">
          {/* В карточках «Добавить товар» — первая карточка сетки; в списке — кнопка здесь. */}
          {canEdit && view === "list" ? (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              {t.products.addProduct}
            </Button>
          ) : null}
          {canEdit ? <UploadMenu /> : null}
          <ViewSwitch value={view} onChange={setView} />
        </div>
        <SearchInput
          autoFocus
          aria-label={t.products.list.searchLabel}
          placeholder={t.products.list.searchPlaceholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && search.trim() !== "") {
              event.preventDefault();
              setOpenWhenFound(search.trim());
            }
          }}
        />
        {canImport ? <LastImport /> : null}
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <FilterChips value={filter} onChange={setFilter} />
          {canEdit && view === "cards" && items.length > 0 ? (
            <Button
              variant={selectMode ? "soft" : "ghost"}
              size="sm"
              aria-pressed={selectMode}
              onClick={() => (selectMode ? stopSelecting() : setSelecting(true))}
            >
              <ListChecks aria-hidden="true" />
              {selectMode ? t.products.card.selectDone : t.products.card.select}
            </Button>
          ) : null}
        </div>
        {noTariffs && items.length > 0 ? (
          <FormAlert tone="info">
            {t.products.list.noTariffs}{" "}
            {canSetupTariffs ? (
              <Link
                to={sectionById("tariffs").path as string}
                className="text-brand underline-offset-4 hover:underline"
              >
                {t.domain.installment.setupTariffs}
              </Link>
            ) : (
              t.domain.installment.whoSetsTariffs()
            )}
          </FormAlert>
        ) : null}

        {first ? (
          list.isError ? (
            <ErrorState
              error={list.error}
              onRetry={() => void list.refetch()}
              retrying={list.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : nothingAtAll ? (
          <StateCard
            icon={Package}
            art="box"
            title={t.products.list.empty.title}
            action={
              canEdit ? (
                <div className="flex flex-wrap justify-center gap-sm">
                  <Button onClick={() => setAdding(true)}>{t.products.addProduct}</Button>
                  {canImport ? (
                    <Link to="/products/import" className={buttonVariants({ variant: "soft" })}>
                      {t.products.importExcel}
                    </Link>
                  ) : null}
                </div>
              ) : null
            }
          >
            <p>{t.products.list.empty.text}</p>
          </StateCard>
        ) : items.length === 0 ? (
          q === "" && filter !== "all" ? (
            <StateCard icon={Package} title={EMPTY_FILTER[filter].title}>
              <p>{EMPTY_FILTER[filter].text}</p>
            </StateCard>
          ) : (
            <StateCard
              icon={Search}
              title={t.common.nothingFound}
              action={
                <Button
                  variant="soft"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  {t.products.list.notFound.showAll}
                </Button>
              }
            >
              <p>{t.products.list.notFound.text}</p>
            </StateCard>
          )
        ) : view === "list" ? (
          <ProductRows
            items={items}
            pricing={pricing}
            canEdit={canEdit}
            selected={selected}
            onSelected={setSelected}
            {...more}
            onNotice={setNotice}
          />
        ) : (
          <ProductGrid
            items={items}
            pricing={pricing}
            canEdit={canEdit}
            selectMode={selectMode}
            selected={selected}
            onSelected={setSelected}
            onAdd={() => setAdding(true)}
            {...more}
            onNotice={setNotice}
          />
        )}
      </div>
      {canEdit && selected.size > 0 ? (
        <BulkBar
          ids={[...selected]}
          sample={items.find((p) => selected.has(p.id))}
          archived={filter === "archived"}
          onClear={stopSelecting}
          onDone={(next) => {
            stopSelecting();
            setNotice(next);
          }}
        />
      ) : notice ? (
        <NoticeBar notice={notice} onNotice={setNotice} />
      ) : null}
      {adding ? (
        <QuickAddDialog
          onClose={() => setAdding(false)}
          onAdded={(product) => setNotice({ text: t.products.quickAdd.added(product.title) })}
        />
      ) : null}
    </Page>
  );
}

/** Карточки или список — значок с подписью; на телефоне подпись только для диктора. */
function ViewSwitch({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const option = (key: View, Icon: typeof LayoutGrid, label: string) => ({
    key,
    label: (
      <span className="flex items-center gap-xs">
        <Icon className="size-icon-md" aria-hidden="true" />
        <span className="max-sm:sr-only">{label}</span>
      </span>
    ),
  });
  return (
    <Segmented
      legend={t.products.view.legend}
      value={value}
      onChange={onChange}
      className="ml-auto w-auto flex-nowrap"
      options={[
        option("cards", LayoutGrid, t.products.view.cards),
        option("list", LayoutList, t.products.view.list),
      ]}
    />
  );
}

/** Файлы — в одном меню «Загрузить»: Excel и фото папкой; ниже — выгрузка и образец. */
function UploadMenu() {
  const navigate = useNavigate();
  const canImport = useRoleCan("products.import");
  const download = useMutation({ mutationFn: (run: () => Promise<void>) => run() });
  return (
    <div className="flex flex-col items-start gap-xxs">
      <Menu
        label={
          <>
            <Upload aria-hidden="true" />
            {t.products.more.upload}
          </>
        }
        disabled={download.isPending}
        align="start"
      >
        {canImport ? (
          <DropdownMenuItem onSelect={() => void navigate({ to: "/products/import" })}>
            {t.products.importExcel}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => void navigate({ to: "/products/photos" })}>
          {t.products.more.photos}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => download.mutate(downloadExport)}>
          {t.products.more.export}
        </DropdownMenuItem>
        {canImport ? (
          <DropdownMenuItem onSelect={() => download.mutate(downloadTemplate)}>
            {t.products.more.template}
          </DropdownMenuItem>
        ) : null}
      </Menu>
      {download.isPending ? (
        <p className="text-small text-mute">{t.products.more.preparing}</p>
      ) : null}
      {download.isError ? (
        <FormAlert>{failureText(download.error, 0) ?? t.products.more.downloadFailed}</FormAlert>
      ) : null}
    </div>
  );
}

/** Последняя загрузка из Excel: идёт, прервалась, можно отменить или качаются фото — плашка. */
function LastImport() {
  const imports = useQuery({
    ...importsQueryOptions(),
    // Пока пишется или качаются фото — ход обновляется сам.
    refetchInterval: (q) => {
      const last = q.state.data?.[0];
      const running =
        last !== undefined &&
        !last.undoneAt &&
        (last.status === "importing" || last.photos.total > last.photos.done + last.photos.failed);
      return running ? 5000 : false;
    },
  });
  const last = imports.data?.[0];
  if (!last || last.undoneAt) return null;
  const photosLeft = last.photos.total - last.photos.done - last.photos.failed;
  const canUndo = last.undoUntil !== null && new Date(last.undoUntil).getTime() > Date.now();
  if (!canUndo && photosLeft <= 0 && last.status !== "importing" && last.status !== "failed") {
    return null;
  }
  const r = last.result;
  const n = (v: number) => groupDigits(BigInt(v));
  return (
    <div className="flex flex-wrap items-center gap-md card px-lg py-sm">
      <p className="text-small">
        {last.status === "importing"
          ? t.products.lastImport.running(last.fileName)
          : last.status === "failed"
            ? t.products.lastImport.failed(last.fileName)
            : t.products.lastImport.done(
                last.fileName,
                r ? { created: n(r.created), updated: n(r.updated) } : null,
              )}
        {photosLeft > 0
          ? t.products.lastImport.photos(n(last.photos.done), n(last.photos.total))
          : ""}
      </p>
      <Link
        to="/products/import/$importId"
        params={{ importId: last.id }}
        className="flex min-h-touch items-center text-small text-brand underline-offset-4 hover:underline"
      >
        {last.status === "failed"
          ? t.products.lastImport.resume
          : canUndo
            ? t.products.lastImport.openUndo
            : t.products.lastImport.open}
      </Link>
    </div>
  );
}

function FilterChips({
  value,
  onChange,
}: {
  value: ProductFilter;
  onChange: (value: ProductFilter) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-sm">
      <legend className="sr-only">{t.products.filter.legend}</legend>
      {FILTERS.map((f) => (
        <label
          key={f.value}
          className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
            value === f.value
              ? "border-brand bg-brand-soft text-brand-soft-ink"
              : "border-hairline bg-surface text-ink hover:bg-surface-pressed"
          }`}
        >
          <Radio
            name="products-filter"
            className="sr-only"
            checked={value === f.value}
            onChange={() => onChange(f.value)}
          />
          {f.label}
        </label>
      ))}
    </fieldset>
  );
}

function ProductRows({
  items,
  pricing,
  canEdit,
  selected,
  onSelected,
  hasMore,
  loadMore,
  loadingMore,
  loadMoreError,
  onNotice,
}: {
  items: ProductDto[];
  pricing: Pricing;
  canEdit: boolean;
  selected: Set<string>;
  onSelected: (next: Set<string>) => void;
  hasMore: boolean;
  loadMore: () => void;
  loadingMore: boolean;
  /** Следующая страница не загрузилась — подгрузка ждёт «Повторить». */
  loadMoreError: Error | null;
  onNotice: (notice: Notice) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => ROW_ESTIMATE,
    getItemKey: (index) => items[index]?.id ?? index,
    overscan: 8,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });
  const rows = virtualizer.getVirtualItems();
  const lastIndex = rows[rows.length - 1]?.index ?? 0;
  // Подгрузка у конца списка; после ошибки — только по «Повторить», без цикла.
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  const blocked = loadingMore || loadMoreError !== null;
  useEffect(() => {
    if (hasMore && !blocked && lastIndex >= items.length - 10) loadMoreRef.current();
  }, [hasMore, blocked, lastIndex, items.length]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelected(next);
  };

  return (
    <div className="flex flex-col gap-sm">
      {canEdit ? <SelectAll items={items} selected={selected} onSelected={onSelected} /> : null}
      <ul
        ref={listRef}
        aria-label={t.products.list.label}
        className="relative overflow-hidden card"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {rows.map((row) => {
          const product = items[row.index] as ProductDto;
          return (
            <li
              key={product.id}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 right-0 left-0 border-b border-hairline last:border-b-0"
              style={{
                transform: `translateY(${row.start - virtualizer.options.scrollMargin}px)`,
              }}
            >
              <ProductRow
                product={product}
                pricing={pricing}
                canEdit={canEdit}
                checked={selected.has(product.id)}
                onCheck={() => toggle(product.id)}
                onNotice={onNotice}
              />
            </li>
          );
        })}
      </ul>
      <MoreState
        hasMore={hasMore}
        loadMore={loadMore}
        loadingMore={loadingMore}
        loadMoreError={loadMoreError}
      />
    </div>
  );
}

/** Подгрузка у конца сетки (за экран до конца); после ошибки — только по «Повторить». */
function useLoadNearEnd(
  sentinel: React.RefObject<HTMLElement | null>,
  {
    hasMore,
    blocked,
    loadMore,
    count,
  }: {
    hasMore: boolean;
    blocked: boolean;
    loadMore: () => void;
    count: number;
  },
) {
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !hasMore || blocked || typeof IntersectionObserver === "undefined") return;
    // Пересоздаётся на каждой новой странице: конец всё ещё виден — грузим дальше.
    void count;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { rootMargin: "100% 0%" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [sentinel, hasMore, blocked, count]);
}

/**
 * Сетка карточек: на телефоне 2 колонки, шире — сколько помещается (на ПК 3–5).
 * Первая карточка — «+ Добавить товар». Карточки появляются ступенькой. Флажок
 * выбора — при наведении или в режиме выбора; в режиме выбора нажатие на
 * карточку выбирает её, а не открывает.
 */
function ProductGrid({
  items,
  pricing,
  canEdit,
  selectMode,
  selected,
  onSelected,
  onAdd,
  hasMore,
  loadMore,
  loadingMore,
  loadMoreError,
  onNotice,
}: {
  items: ProductDto[];
  pricing: Pricing;
  canEdit: boolean;
  selectMode: boolean;
  selected: Set<string>;
  onSelected: (next: Set<string>) => void;
  onAdd: () => void;
  hasMore: boolean;
  loadMore: () => void;
  loadingMore: boolean;
  loadMoreError: Error | null;
  onNotice: (notice: Notice) => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  useLoadNearEnd(sentinel, {
    hasMore,
    blocked: loadingMore || loadMoreError !== null,
    loadMore,
    count: items.length,
  });
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelected(next);
  };
  return (
    <div className="flex flex-col gap-md">
      {selectMode ? <SelectAll items={items} selected={selected} onSelected={onSelected} /> : null}
      <ul
        aria-label={t.products.list.label}
        className="grid grid-cols-2 gap-md sm:grid-cols-[repeat(auto-fill,minmax(var(--spacing-product-card),1fr))]"
      >
        {canEdit ? (
          <li className="row-rise">
            <AddTile onClick={onAdd} />
          </li>
        ) : null}
        {items.map((product, index) => (
          <li
            key={product.id}
            className="row-rise"
            style={{ "--row": Math.min(index + 1, STEP_MAX) } as CSSProperties}
          >
            <GridCard
              product={product}
              pricing={pricing}
              canEdit={canEdit}
              selectMode={selectMode}
              checked={selected.has(product.id)}
              onCheck={() => toggle(product.id)}
              onNotice={onNotice}
            />
          </li>
        ))}
      </ul>
      <div ref={sentinel} />
      <MoreState
        hasMore={hasMore}
        loadMore={loadMore}
        loadingMore={loadingMore}
        loadMoreError={loadMoreError}
        button
      />
    </div>
  );
}

/** Первая карточка сетки: большая цель «+ Добавить товар» — быстрое окно. */
function AddTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t.products.addProduct}
      aria-describedby="products-add-hint"
      className="lift flex size-full min-h-product-card cursor-pointer flex-col items-center justify-center gap-md rounded-lg border-2 border-dashed border-brand bg-brand-soft p-lg text-center text-brand-soft-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="glyph-tile size-section-tile">
        <Plus className="size-icon" aria-hidden="true" />
      </span>
      <span className="text-body-strong">{t.products.addProduct}</span>
      <span id="products-add-hint" className="text-small">
        {t.products.card.addHint}
      </span>
    </button>
  );
}

/** «Выбрать все загруженные (N)» — над сеткой в режиме выбора и над списком. */
function SelectAll({
  items,
  selected,
  onSelected,
}: {
  items: ProductDto[];
  selected: Set<string>;
  onSelected: (next: Set<string>) => void;
}) {
  const allSelected = items.length > 0 && items.every((p) => selected.has(p.id));
  return (
    <label className="flex min-h-touch w-fit cursor-pointer items-center gap-md text-small text-mute">
      <Checkbox
        checked={allSelected}
        onChange={() => onSelected(allSelected ? new Set() : new Set(items.map((p) => p.id)))}
        className="size-icon-md accent-brand"
      />
      {t.products.list.selectAll(items.length)}
    </label>
  );
}

/** Под списком: «Загружаем ещё…», ошибка с «Повторить» или «Показать ещё». */
function MoreState({
  hasMore,
  loadMore,
  loadingMore,
  loadMoreError,
  button = false,
}: {
  hasMore: boolean;
  loadMore: () => void;
  loadingMore: boolean;
  loadMoreError: Error | null;
  /** Кнопка «Показать ещё» — если сама подгрузка не сработала (старый браузер). */
  button?: boolean;
}) {
  if (loadingMore) return <p className="text-small text-mute">{t.products.list.loadingMore}</p>;
  if (loadMoreError) {
    return (
      <div className="flex flex-wrap items-center gap-md">
        <FormAlert>{t.products.list.loadMoreFailed(failureText(loadMoreError, 0))}</FormAlert>
        <Button variant="soft" onClick={loadMore}>
          {t.common.retry}
        </Button>
      </div>
    );
  }
  if (button && hasMore) {
    return (
      <Button variant="soft" className="self-center" onClick={loadMore}>
        {t.products.card.showMore}
      </Button>
    );
  }
  return null;
}

/** «От X ₽ в месяц» и рядом срок, взнос и наценка того же варианта (D-054). */
function paymentLines(
  pricing: Pricing,
  product: ProductDto,
): {
  main: string;
  detail: string | null;
  /** Карточка: крупно «от X ₽/мес», под ним срок, взнос и наценка. */
  card: string;
  terms: string | null;
  from: FromPayment | null;
} {
  const none = (text: string) => ({
    main: text,
    detail: null,
    card: text,
    terms: null,
    from: null,
  });
  if (!product.installmentEnabled) return none(t.products.payment.cashOnly);
  if (pricing.state === "loading") return none(t.products.payment.counting);
  if (pricing.state === "error") return none(t.products.payment.tariffsFailed);
  const from = fromPayment(pricing.tariffs, product.priceKop, product.tariffIds);
  if (from === null) return none(t.products.payment.noTariff);
  const { regular, termMonths, down, markup } = from.quote;
  // Две короткие строки: платёж и срок, затем взнос и наценка (в карточке — все сроки).
  return {
    main: t.products.payment.main(formatRub(regular), termMonths),
    detail: t.products.payment.detail(formatRub(down), formatRub(markup)),
    card: t.products.card.monthly(formatRub(regular)),
    terms: t.products.card.terms(termMonths, formatRub(down), formatRub(markup)),
    from,
  };
}

/** Карточка сетки: общий вид (ProductCard) + выбор, ссылка и правка цены этой страницы. */
function GridCard({
  product,
  pricing,
  canEdit,
  selectMode,
  checked,
  onCheck,
  onNotice,
}: {
  product: ProductDto;
  pricing: Pricing;
  canEdit: boolean;
  selectMode: boolean;
  checked: boolean;
  onCheck: () => void;
  onNotice: (notice: Notice) => void;
}) {
  const payment = paymentLines(pricing, product);
  const checkId = `product-select-${product.id}`;
  return (
    <ProductCard
      product={product}
      selected={checked}
      canAddPhoto={canEdit}
      main={(className) =>
        selectMode ? (
          // Режим выбора: вся карточка — подпись флажка.
          <label htmlFor={checkId} className={cn(className, "cursor-pointer")}>
            {product.title}
          </label>
        ) : (
          <Link to="/products/$productId" params={{ productId: product.id }} className={className}>
            {product.title}
          </Link>
        )
      }
      monthly={{ text: payment.card, strong: payment.from !== null }}
      terms={payment.terms}
      price={<PriceCell product={product} canEdit={canEdit} onNotice={onNotice} variant="card" />}
      select={
        canEdit ? (
          <label
            className={cn(
              "grid size-touch cursor-pointer place-items-center rounded-full bg-surface shadow-raised transition-opacity duration-(--duration-press) ease-premium has-focus-visible:opacity-100 has-focus-visible:ring-2 has-focus-visible:ring-brand",
              // Вне режима выбора флажок виден только при наведении (на ПК) и с клавиатуры.
              selectMode || checked
                ? "opacity-100"
                : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
            )}
          >
            <Checkbox
              id={checkId}
              aria-label={t.products.list.select(product.title)}
              checked={checked}
              onChange={onCheck}
              className="size-icon-md accent-brand"
            />
          </label>
        ) : undefined
      }
    />
  );
}

function ProductRow({
  product,
  pricing,
  canEdit,
  checked,
  onCheck,
  onNotice,
}: {
  product: ProductDto;
  pricing: Pricing;
  canEdit: boolean;
  checked: boolean;
  onCheck: () => void;
  onNotice: (notice: Notice) => void;
}) {
  const navigate = useNavigate();
  const payment = paymentLines(pricing, product);
  return (
    <div className="flex min-h-product-row items-center gap-md px-lg py-sm">
      {canEdit ? (
        <Checkbox
          aria-label={t.products.list.select(product.title)}
          checked={checked}
          onChange={onCheck}
          className="size-icon-md shrink-0 cursor-pointer accent-brand"
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-xxs">
        <div className="flex items-center gap-md">
          <button
            type="button"
            onClick={() =>
              void navigate({ to: "/products/$productId", params: { productId: product.id } })
            }
            className="flex min-h-touch min-w-0 flex-1 cursor-pointer items-center rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ProductLine product={product} />
          </button>
          <span className="hidden w-product-payment shrink-0 text-right text-small tabular lg:block">
            <span className={payment.from ? "text-ink" : "text-mute"}>{payment.main}</span>
            {payment.detail ? <span className="block text-mute">{payment.detail}</span> : null}
          </span>
          <PriceCell product={product} canEdit={canEdit} onNotice={onNotice} />
        </div>
        {/* Узкий экран: только платёж в месяц; взнос и наценка — в карточке товара. */}
        <p className="text-small text-mute tabular lg:hidden">
          <span className={payment.from ? "text-ink" : undefined}>{payment.main}</span>
        </p>
      </div>
    </div>
  );
}

/**
 * Цена: нажать — поле в строке. Enter или уход из поля — сохранить, Esc —
 * отменить. Сохраняется только цена, строка остаётся на месте; ошибка —
 * откат; после — «Сохранено · Отменить». В карточке сетки — тише и слева.
 */
function PriceCell({
  product,
  canEdit,
  onNotice,
  variant = "row",
}: {
  product: ProductDto;
  canEdit: boolean;
  onNotice: (notice: Notice) => void;
  variant?: "row" | "card";
}) {
  const card = variant === "card";
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const focusBack = useRef(false);
  useEffect(() => {
    if (!editing && focusBack.current) {
      focusBack.current = false;
      button.current?.focus();
    }
  }, [editing]);

  /** Цена сразу на месте; сервер отказал — как было. */
  const change = async (priceKop: number, before: number) => {
    patchProductInLists(queryClient, product.id, { priceKop });
    try {
      await setProductPrice(product.id, priceKop);
    } catch (error) {
      patchProductInLists(queryClient, product.id, { priceKop: before });
      throw error;
    }
    // Карточка товара возьмёт свежую цену; список не перезапрашиваем — строка не прыгает.
    void invalidateProductCards(queryClient);
  };
  const save = useMutation({
    mutationFn: ({ priceKop, before }: { priceKop: number; before: number }) =>
      change(priceKop, before),
    onSuccess: (_result, { priceKop, before }) =>
      onNotice({
        text: t.products.price.changed(
          product.title,
          formatRub(BigInt(before)),
          formatRub(BigInt(priceKop)),
        ),
        undo: () => change(before, priceKop),
      }),
  });

  if (!canEdit) {
    return (
      <span
        className={
          card
            ? "text-body text-mute tabular"
            : "shrink-0 text-right text-body-strong tabular lg:w-product-price"
        }
      >
        {formatRub(BigInt(product.priceKop))}
      </span>
    );
  }

  const close = (back: boolean) => {
    focusBack.current = back;
    setEditing(false);
    setInvalid(false);
  };
  /** Сохранить введённое; неверное — подсказка, поле остаётся открытым. */
  const commit = (back: boolean): boolean => {
    const price = parsePrice(text);
    if (price === null) {
      setInvalid(true);
      return false;
    }
    close(back);
    if (price !== product.priceKop) save.mutate({ priceKop: price, before: product.priceKop });
    return true;
  };

  if (!editing) {
    return (
      <span
        className={
          card
            ? "-ml-sm flex flex-col items-start"
            : "flex shrink-0 flex-col items-end lg:w-product-price-edit"
        }
      >
        <button
          ref={button}
          type="button"
          // Не disabled: фокус после Enter возвращается сюда, пока цена сохраняется.
          aria-disabled={save.isPending ? true : undefined}
          onClick={() => {
            if (save.isPending) return;
            setText(rubles(product.priceKop));
            setEditing(true);
            save.reset();
          }}
          aria-label={t.products.price.editLabel(formatRub(BigInt(product.priceKop)))}
          className={cn(
            "min-h-touch cursor-pointer rounded-md px-sm tabular underline-offset-4 hover:bg-surface-pressed hover:underline aria-disabled:cursor-wait aria-disabled:text-mute",
            card ? "text-left text-body text-mute hover:text-ink" : "text-right text-body-strong",
          )}
        >
          {formatRub(BigInt(product.priceKop))}
        </button>
        {save.isError ? (
          <FormAlert>{failureText(save.error, 0) ?? t.products.price.saveFailed}</FormAlert>
        ) : null}
      </span>
    );
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    commit(true);
  };
  const hintId = `price-hint-${product.id}`;
  return (
    <form
      onSubmit={submit}
      className={
        card
          ? "flex w-full flex-col items-stretch gap-xxs"
          : "flex w-product-price-field shrink-0 flex-col items-end gap-xxs lg:w-product-price-edit"
      }
    >
      <Input
        autoFocus
        aria-label={t.products.price.inputLabel(product.title)}
        aria-describedby={hintId}
        inputMode="numeric"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close(true);
          }
        }}
        onBlur={() => {
          // Ушли из поля: верное — сохранить, неверное — вернуть как было.
          if (!commit(false)) close(false);
        }}
        aria-invalid={invalid ? true : undefined}
        className="h-touch text-right tabular"
      />
      <span id={hintId} className={cn("text-caption text-mute", !card && "text-right")}>
        {invalid ? (
          <span className="text-danger-ink">{t.products.price.invalid}</span>
        ) : (
          t.products.price.keys
        )}
      </span>
    </form>
  );
}

/** Сделанное — внизу на 10 с; пока фокус на панели, не исчезает. */
function NoticeBar({
  notice,
  onNotice,
}: {
  notice: Notice;
  onNotice: (next: Notice | null) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Кнопка, с которой начали действие, исчезла вместе с панелью выбора —
  // фокус переходит сюда, а не теряется.
  useEffect(() => {
    if (document.activeElement === document.body) bar.current?.focus();
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      timer = setTimeout(() => {
        if (bar.current?.contains(document.activeElement)) arm();
        else onNotice(null);
      }, NOTICE_MS);
    };
    arm();
    return () => clearTimeout(timer);
  }, [onNotice]);
  const undo = notice.undo;
  return (
    <BottomBar barRef={bar}>
      <p className="mr-auto text-small-strong" role="status">
        {failed ? t.products.notice.undoFailed : notice.text}
      </p>
      {undo ? (
        <Button
          variant="soft"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(false);
            try {
              await undo();
              onNotice(null);
            } catch {
              setFailed(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? t.products.notice.undoing : t.products.notice.undo}
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.common.close}
        onClick={() => onNotice(null)}
      >
        <X aria-hidden="true" />
      </Button>
    </BottomBar>
  );
}

function BottomBar({
  children,
  barRef,
}: {
  children: ReactNode;
  barRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={barRef}
      tabIndex={barRef ? -1 : undefined}
      className="sticky bottom-(--bottom-bar) z-10 -mx-lg mt-lg flex flex-wrap items-center gap-sm border-t border-hairline bg-chrome backdrop-blur-xl px-lg py-md sm:-mx-xxl sm:px-xxl"
    >
      {children}
    </div>
  );
}

/** Выбрано несколько: одно действие сразу для всех; в архиве — «Вернуть». */
function BulkBar({
  ids,
  sample,
  archived,
  onClear,
  onDone,
}: {
  ids: string[];
  sample: ProductDto | undefined;
  archived: boolean;
  onClear: () => void;
  onDone: (notice: Notice) => void;
}) {
  const queryClient = useQueryClient();
  const [priceOpen, setPriceOpen] = useState(false);
  const runBulk = async (target: string[], action: BulkAction) => {
    const result = await bulkUpdateProducts(target, action);
    await invalidateProducts(queryClient);
    return result;
  };
  const run = useMutation({
    mutationFn: (action: BulkAction) => runBulk(ids, action),
    onSuccess: (result, action) => {
      setPriceOpen(false);
      const n = result.updated;
      const target = [...ids];
      if (action.kind === "archive") {
        onDone({
          text: t.products.bulk.archived(n),
          undo: async () => {
            await runBulk(target, { kind: "restore" });
          },
        });
      } else if (action.kind === "restore") {
        onDone({
          text: t.products.bulk.restored(n),
          undo: async () => {
            await runBulk(target, { kind: "archive" });
          },
        });
      } else if (result.clamped > 0) {
        onDone({
          text: t.products.bulk.clamped(
            n,
            result.clamped,
            formatRub(BigInt(MONEY.minKop)),
            formatRub(BigInt(MONEY.maxKop)),
          ),
        });
      } else {
        onDone({ text: t.products.bulk.done(n) });
      }
    },
  });
  const act = (action: BulkAction) => run.mutate(action);
  const message = run.isError ? (failureText(run.error, 0) ?? t.common.failedRetry) : null;
  const pending = run.isPending;
  return (
    <BottomBar>
      <span className="mr-auto text-small-strong">{t.products.bulk.selected(ids.length)}</span>
      {archived ? (
        <Button variant="soft" onClick={() => act({ kind: "restore" })} disabled={pending}>
          {t.products.bulk.restore}
        </Button>
      ) : (
        <>
          <Button variant="soft" onClick={() => setPriceOpen(true)} disabled={pending}>
            {t.products.bulk.changePrice}
          </Button>
          <Menu label={t.products.bulk.stock} disabled={pending}>
            {STOCK_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onSelect={() => act({ kind: "stock", stockStatus: o.value })}
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </Menu>
          <Menu label={t.common.more} disabled={pending}>
            <DropdownMenuLabel>{t.products.bulk.inSale}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => act({ kind: "show" })}>
              {t.products.bulk.show}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => act({ kind: "hide" })}>
              {t.products.bulk.hide}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t.products.bulk.installment}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => act({ kind: "installment", enabled: true })}>
              {t.products.bulk.installmentOn}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => act({ kind: "installment", enabled: false })}>
              {t.products.bulk.installmentOff}
            </DropdownMenuItem>
          </Menu>
          <Button variant="soft" onClick={() => act({ kind: "archive" })} disabled={pending}>
            {t.products.bulk.archive}
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.products.bulk.clear}
        onClick={onClear}
        disabled={pending}
      >
        <X aria-hidden="true" />
      </Button>
      {message && !priceOpen ? <FormAlert>{message}</FormAlert> : null}
      {priceOpen ? (
        <BulkPriceDialog
          count={ids.length}
          sample={sample}
          pending={pending}
          error={message}
          onCancel={() => {
            setPriceOpen(false);
            run.reset();
          }}
          onApply={act}
        />
      ) : null}
    </BottomBar>
  );
}

function Menu({
  label,
  disabled,
  align = "end",
  children,
}: {
  label: ReactNode;
  disabled: boolean;
  align?: "start" | "end";
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant="soft">
          {label}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
