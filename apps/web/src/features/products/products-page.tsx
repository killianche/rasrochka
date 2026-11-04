// «Товары» (этап 2 плана каталога, раскадровка prototype/catalog/products):
// поиск (в фокусе сразу; точный артикул или штрихкод + Enter открывает товар —
// так работает и сканер), простые фильтры, длинный список без тормозов
// (рисуются только видимые строки), «от X ₽ в месяц» по условиям магазина,
// правка цены прямо в строке с «Отменить», выбор нескольких → одно действие.
// Одно главное действие — «Добавить товар». Кассир и наблюдатель — только
// смотрят.
import { formatRub } from "@rasrochka/core";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ImageOff, Package, Plus, Search, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { sectionById } from "@/access/sections";
import {
  type BulkAction,
  bulkUpdateProducts,
  downloadExport,
  downloadTemplate,
  fileUrl,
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
import { Input } from "@/components/ui/input";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "@/features/shell/me-context";
import { useOrgWritable } from "@/features/shell/pending-org-notice";
import { BulkPriceDialog } from "./bulk-price-dialog";
import { type FromPayment, fromPayment } from "./from-payment";
import { parsePrice, rubles } from "./product-form";
import { productsGenitive, productsWord } from "./words";

const FILTERS: Array<{ value: ProductFilter; label: string }> = [
  { value: "all", label: "Все" },
  { value: "active", label: "В продаже" },
  { value: "hidden", label: "Скрытые" },
  { value: "no_photo", label: "Без фото" },
  { value: "archived", label: "Архив" },
];

/** Пустой фильтр без поиска — своими словами, а не «проверьте написание». */
const EMPTY_FILTER: Record<Exclude<ProductFilter, "all">, { title: string; text: string }> = {
  active: { title: "В продаже ничего нет", text: "Все товары скрыты или в архиве." },
  hidden: { title: "Скрытых товаров нет", text: "Скрытый товар не виден в продаже, но не удалён." },
  no_photo: { title: "У всех товаров есть фото", text: "Здесь появятся товары без фото." },
  archived: {
    title: "Архив пуст",
    text: "Сюда попадают убранные товары — их можно вернуть одной кнопкой.",
  },
};

export const STOCK_OPTIONS: Array<{ value: ProductDto["stockStatus"]; label: string }> = [
  { value: "in_stock", label: "В наличии" },
  { value: "on_order", label: "Под заказ" },
  { value: "out", label: "Нет в наличии" },
];

const STOCK_BADGE: Record<ProductDto["stockStatus"], string | null> = {
  in_stock: null,
  on_order: "Под заказ",
  out: "Нет в наличии",
};

/** Оценка высоты строки; настоящая меряется (крупный шрифт, узкий экран). */
const ROW_ESTIMATE = 80;
/** Сколько держится «Сохранено · Отменить». */
const NOTICE_MS = 10_000;

/** Владелец и продавец меняют товары; остальные — смотрят. */
/** Менять товары: владелец и продавец, и магазин не «только для чтения» (D-070). */
export function useCanEditProducts(): boolean {
  const role = useMe().activeOrg?.role;
  const writable = useOrgWritable();
  return writable && (role === "owner" || role === "manager");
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
  const isOwner = useMe().activeOrg?.role === "owner";
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 150);
  const [filter, setFilter] = useState<ProductFilter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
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
  const noTariffs = tariffs.data !== undefined && !tariffs.data.some((t) => t.isActive);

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

  return (
    <Page title="Товары">
      <div className="flex flex-col gap-lg">
        {/* Действия — строкой сверху, поиск — во всю ширину: поле не сжимается кнопками. */}
        {canEdit ? (
          <div className="flex flex-wrap gap-sm">
            <Link to="/products/new" className={buttonVariants({ variant: "primary" })}>
              <Plus aria-hidden="true" />
              Добавить товар
            </Link>
            {/* На телефоне — в меню «Excel»: три кнопки строкой не помещаются и отодвигают список. */}
            {isOwner ? (
              <Link
                to="/products/import"
                className={buttonVariants({ variant: "soft", className: "max-sm:hidden" })}
              >
                Загрузить из Excel
              </Link>
            ) : null}
            <MoreMenu />
          </div>
        ) : null}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
            aria-hidden="true"
          />
          <Input
            type="search"
            autoFocus
            aria-label="Найти товар"
            placeholder="Название, артикул или штрихкод"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && search.trim() !== "") {
                event.preventDefault();
                setOpenWhenFound(search.trim());
              }
            }}
            className="pl-xxxl"
          />
        </div>
        {isOwner ? <LastImport /> : null}
        <FilterChips value={filter} onChange={setFilter} />
        {noTariffs && items.length > 0 ? (
          <FormAlert tone="info">
            Платёж в месяц появится, когда будут условия рассрочки.{" "}
            {isOwner ? (
              <Link
                to={sectionById("tariffs").path as string}
                className="text-brand underline-offset-4 hover:underline"
              >
                Настроить условия
              </Link>
            ) : (
              "Их настраивает владелец магазина."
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
            title="Товаров пока нет"
            action={
              canEdit ? (
                <div className="flex flex-wrap justify-center gap-sm">
                  <Link to="/products/new" className={buttonVariants({ variant: "primary" })}>
                    Добавить товар
                  </Link>
                  {isOwner ? (
                    <Link to="/products/import" className={buttonVariants({ variant: "soft" })}>
                      Загрузить из Excel
                    </Link>
                  ) : null}
                </div>
              ) : null
            }
          >
            <p>
              Добавьте товары, чтобы быстрее оформлять рассрочки: платёж в месяц по вашим условиям
              посчитается сам. Рассрочку можно оформить и на товар, которого здесь нет.
            </p>
          </StateCard>
        ) : items.length === 0 ? (
          q === "" && filter !== "all" ? (
            <StateCard icon={Package} title={EMPTY_FILTER[filter].title}>
              <p>{EMPTY_FILTER[filter].text}</p>
            </StateCard>
          ) : (
            <StateCard
              icon={Search}
              title="Ничего не нашли"
              action={
                <Button
                  variant="soft"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  Показать все товары
                </Button>
              }
            >
              <p>Проверьте написание или поищите по артикулу или штрихкоду.</p>
            </StateCard>
          )
        ) : (
          <ProductRows
            items={items}
            pricing={pricing}
            canEdit={canEdit}
            selected={selected}
            onSelected={setSelected}
            hasMore={list.hasNextPage}
            loadMore={() => void list.fetchNextPage()}
            loadingMore={list.isFetchingNextPage}
            loadMoreError={list.isFetchNextPageError ? list.error : null}
            onNotice={setNotice}
          />
        )}
      </div>
      {canEdit && selected.size > 0 ? (
        <BulkBar
          ids={[...selected]}
          sample={items.find((p) => selected.has(p.id))}
          archived={filter === "archived"}
          onClear={() => setSelected(new Set())}
          onDone={(next) => {
            setSelected(new Set());
            setNotice(next);
          }}
        />
      ) : notice ? (
        <NoticeBar notice={notice} onNotice={setNotice} />
      ) : null}
    </Page>
  );
}

/** Реже нужное — в одном меню: выгрузка, фото папкой, образец Excel. */
function MoreMenu() {
  const navigate = useNavigate();
  const isOwner = useMe().activeOrg?.role === "owner";
  const download = useMutation({ mutationFn: (run: () => Promise<void>) => run() });
  return (
    <div className="flex flex-col items-end gap-xxs">
      <Menu
        label={
          <>
            <span className="sm:hidden">Excel</span>
            <span className="max-sm:hidden">Excel и фото</span>
          </>
        }
        disabled={download.isPending}
      >
        {isOwner ? (
          <DropdownMenuItem
            className="sm:hidden"
            onSelect={() => void navigate({ to: "/products/import" })}
          >
            Загрузить из Excel
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => download.mutate(downloadExport)}>
          Выгрузить товары в Excel
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void navigate({ to: "/products/photos" })}>
          Фото папкой или архивом
        </DropdownMenuItem>
        {isOwner ? (
          <DropdownMenuItem onSelect={() => download.mutate(downloadTemplate)}>
            Скачать образец Excel
          </DropdownMenuItem>
        ) : null}
      </Menu>
      {download.isPending ? <p className="text-small text-mute">Готовим файл…</p> : null}
      {download.isError ? (
        <FormAlert>{failureText(download.error, 0) ?? "Файл не скачался. Повторите"}</FormAlert>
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
  const n = (v: number) => new Intl.NumberFormat("ru-RU").format(v);
  return (
    <div className="flex flex-wrap items-center gap-md rounded-md bg-surface px-lg py-sm">
      <p className="text-small">
        {last.status === "importing"
          ? `Идёт загрузка «${last.fileName}»`
          : last.status === "failed"
            ? `Загрузка «${last.fileName}» прервалась`
            : `Загрузили «${last.fileName}»${r ? `: новых ${n(r.created)}, обновлено ${n(r.updated)}` : ""}`}
        {photosLeft > 0 ? ` · фото ${n(last.photos.done)} из ${n(last.photos.total)}` : ""}
      </p>
      <Link
        to="/products/import/$importId"
        params={{ importId: last.id }}
        className="flex min-h-touch items-center text-small text-brand underline-offset-4 hover:underline"
      >
        {last.status === "failed" ? "Продолжить" : canUndo ? "Открыть · можно отменить" : "Открыть"}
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
      <legend className="sr-only">Какие товары показать</legend>
      {FILTERS.map((f) => (
        <label
          key={f.value}
          className={`flex h-touch cursor-pointer items-center rounded-full border px-lg text-small-strong has-focus-visible:ring-2 has-focus-visible:ring-brand ${
            value === f.value
              ? "border-brand bg-brand-soft text-brand-soft-ink"
              : "border-outline bg-canvas text-ink hover:bg-surface-pressed"
          }`}
        >
          <input
            type="radio"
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

  const allSelected = items.length > 0 && items.every((p) => selected.has(p.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelected(next);
  };

  return (
    <div className="flex flex-col gap-sm">
      {canEdit ? (
        <label className="flex min-h-touch w-fit cursor-pointer items-center gap-md text-small text-mute">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => onSelected(allSelected ? new Set() : new Set(items.map((p) => p.id)))}
            className="size-icon-md accent-brand"
          />
          Выбрать все загруженные ({items.length})
        </label>
      ) : null}
      <ul
        ref={listRef}
        aria-label="Товары"
        className="relative overflow-hidden rounded-lg bg-surface"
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
      {loadingMore ? <p className="text-small text-mute">Загружаем ещё…</p> : null}
      {loadMoreError ? (
        <div className="flex flex-wrap items-center gap-md">
          <FormAlert>
            Не все товары загрузились. {failureText(loadMoreError, 0) ?? "Проверьте связь"}
          </FormAlert>
          <Button variant="soft" onClick={loadMore}>
            Повторить
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** «От X ₽ в месяц» и рядом срок, взнос и наценка того же варианта (D-054). */
function paymentLines(
  pricing: Pricing,
  product: ProductDto,
): { main: string; detail: string | null; from: FromPayment | null } {
  if (!product.installmentEnabled) return { main: "Только оплата сразу", detail: null, from: null };
  if (pricing.state === "loading") return { main: "Считаем платёж…", detail: null, from: null };
  if (pricing.state === "error")
    return { main: "Условия не загрузились", detail: null, from: null };
  const from = fromPayment(pricing.tariffs, product.priceKop, product.tariffIds);
  if (from === null) return { main: "Нет условий для этой цены", detail: null, from: null };
  const { regular, termMonths, down, markup } = from.quote;
  // Две короткие строки: платёж и срок, затем взнос и наценка (в карточке — все сроки).
  return {
    main: `от ${formatRub(regular)} в месяц · ${termMonths} мес.`,
    detail: `взнос ${formatRub(down)}, наценка ${formatRub(markup)}`,
    from,
  };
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
  const photo = product.photos[0];
  const payment = paymentLines(pricing, product);
  const stock = STOCK_BADGE[product.stockStatus];
  return (
    <div className="flex min-h-[80px] items-center gap-md px-lg py-sm">
      {canEdit ? (
        <input
          type="checkbox"
          aria-label={`Выбрать «${product.title}»`}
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
            className="flex min-h-touch min-w-0 flex-1 cursor-pointer items-center gap-md rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="grid size-[48px] shrink-0 place-items-center overflow-hidden rounded-md bg-canvas">
              {photo ? (
                <img
                  src={fileUrl(photo.thumbUrl)}
                  alt=""
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover"
                />
              ) : (
                <ImageOff className="size-icon-md text-mute" aria-hidden="true" />
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              {/* Две строки, а не одна: на телефоне «Наушники Ар…» не узнать. */}
              <span className="line-clamp-2 text-body-strong">{product.title}</span>
              <span className="flex min-w-0 items-center gap-x-sm overflow-hidden whitespace-nowrap text-small text-mute">
                <span className="truncate tabular">Арт. {product.sku}</span>
                {product.status === "hidden" ? <Badge>Скрыт</Badge> : null}
                {product.archived ? <Badge>В архиве</Badge> : null}
                {stock ? <Badge>{stock}</Badge> : null}
              </span>
            </span>
          </button>
          <span className="hidden w-[260px] shrink-0 text-right text-small tabular lg:block">
            <span className={payment.from ? "text-ink" : "text-mute"}>{payment.main}</span>
            {payment.detail ? <span className="block text-mute">{payment.detail}</span> : null}
          </span>
          <PriceCell product={product} canEdit={canEdit} onNotice={onNotice} />
        </div>
        {/* Узкий экран: платёж — строкой под товаром, во всю ширину. */}
        <p className="text-small text-mute tabular lg:hidden">
          <span className={payment.from ? "text-ink" : undefined}>{payment.main}</span>
          {payment.detail ? `, ${payment.detail}` : null}
        </p>
      </div>
    </div>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full bg-canvas px-sm py-xxs text-caption text-mute">
      {children}
    </span>
  );
}

/**
 * Цена: нажать — поле в строке. Enter или уход из поля — сохранить, Esc —
 * отменить. Сохраняется только цена, строка остаётся на месте; ошибка —
 * откат; после — «Сохранено · Отменить».
 */
function PriceCell({
  product,
  canEdit,
  onNotice,
}: {
  product: ProductDto;
  canEdit: boolean;
  onNotice: (notice: Notice) => void;
}) {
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
        text: `Цена «${product.title}»: ${rubles(before)} → ${rubles(priceKop)} ₽`,
        undo: () => change(before, priceKop),
      }),
  });

  if (!canEdit) {
    return (
      <span className="shrink-0 text-right text-body-strong tabular lg:w-[120px]">
        {rubles(product.priceKop)} ₽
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
      <span className="flex shrink-0 flex-col items-end lg:w-[140px]">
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
          aria-label={`Цена ${rubles(product.priceKop)} ₽, изменить`}
          className="min-h-touch cursor-pointer rounded-md px-sm text-right text-body-strong tabular underline-offset-4 hover:bg-surface-pressed hover:underline aria-disabled:cursor-wait aria-disabled:text-mute"
        >
          {rubles(product.priceKop)} ₽
        </button>
        {save.isError ? (
          <FormAlert>{failureText(save.error, 0) ?? "Цену не сохранили. Повторите"}</FormAlert>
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
      className="flex w-[132px] shrink-0 flex-col items-end gap-xxs lg:w-[140px]"
    >
      <Input
        autoFocus
        aria-label={`Новая цена «${product.title}», рублей`}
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
      <span id={hintId} className="text-right text-caption text-mute">
        {invalid ? (
          <span className="text-danger-ink">Целые рубли, например 45 990</span>
        ) : (
          "Enter — сохранить, Esc — отмена"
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
        {failed ? "Не получилось отменить. Проверьте связь и повторите" : notice.text}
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
          {busy ? "Отменяем" : "Отменить"}
        </Button>
      ) : null}
      <Button variant="ghost" size="icon" aria-label="Закрыть" onClick={() => onNotice(null)}>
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
      className="sticky bottom-(--bottom-bar) z-10 -mx-lg mt-lg flex flex-wrap items-center gap-sm border-t border-hairline bg-canvas px-lg py-md sm:-mx-xxl sm:px-xxl"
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
          text: `В архиве: ${n} ${productsWord(n)}`,
          undo: async () => {
            await runBulk(target, { kind: "restore" });
          },
        });
      } else if (action.kind === "restore") {
        onDone({
          text: `Вернули из архива: ${n} ${productsWord(n)}`,
          undo: async () => {
            await runBulk(target, { kind: "archive" });
          },
        });
      } else if (result.clamped > 0) {
        onDone({
          text: `Цены изменены у ${n} ${productsGenitive(n)}. У ${result.clamped} цена упёрлась в границу: не дешевле 1 ₽ и не дороже 1 млрд ₽`,
        });
      } else {
        onDone({ text: `Готово: изменено ${n} ${productsWord(n)}` });
      }
    },
  });
  const act = (action: BulkAction) => run.mutate(action);
  const message = run.isError ? (failureText(run.error, 0) ?? "Не получилось. Повторите") : null;
  const pending = run.isPending;
  return (
    <BottomBar>
      <span className="mr-auto text-small-strong">Выбрано: {ids.length}</span>
      {archived ? (
        <Button variant="soft" onClick={() => act({ kind: "restore" })} disabled={pending}>
          Вернуть из архива
        </Button>
      ) : (
        <>
          <Button variant="soft" onClick={() => setPriceOpen(true)} disabled={pending}>
            Изменить цену
          </Button>
          <Menu label="Наличие" disabled={pending}>
            {STOCK_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onSelect={() => act({ kind: "stock", stockStatus: o.value })}
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </Menu>
          <Menu label="Ещё" disabled={pending}>
            <DropdownMenuLabel>В продаже</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => act({ kind: "show" })}>Показывать</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => act({ kind: "hide" })}>Скрыть</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Рассрочка</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => act({ kind: "installment", enabled: true })}>
              Можно в рассрочку
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => act({ kind: "installment", enabled: false })}>
              Только оплата сразу
            </DropdownMenuItem>
          </Menu>
          <Button variant="soft" onClick={() => act({ kind: "archive" })} disabled={pending}>
            В архив
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Снять выбор"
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
  children,
}: {
  label: ReactNode;
  disabled: boolean;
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
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
