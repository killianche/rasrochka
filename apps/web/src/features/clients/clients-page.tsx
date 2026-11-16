// «Клиенты» (03 §1.5, 08 §3): поиск по ФИО (Ӏ = I = 1 = l) и цифрам
// телефона, список своих клиентов, «Добавить клиента» — владельцу и продавцу.
// Паспорт в строке — только маской.
//
// Цикл 12 (разбор А-3): в строке — то, ради чего открывают список: кто сколько
// должен и когда следующий платёж (долг — с сервера, одним запросом на страницу);
// хвост паспорта — только в карточке. Первые LISTS.clientsPreview строк,
// остальное — общий «Показать все · N» (дозагружает страницы сервера).
import { formatRub } from "@rasrochka/core";
import { businessToday, LISTS, webPath } from "@rasrochka/rules";
import { formatDayMonthShort, t } from "@rasrochka/texts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useId, useState } from "react";
import { useCan } from "@/access/can";
import {
  type ClientLetterFilter,
  type ClientListItem,
  clientsQueryOptions,
  peopleBoardQueryOptions,
} from "@/api/adapter";
import { LetterDot } from "@/components/client-mark";
import { Page } from "@/components/page";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox, SearchInput } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowDownWideNarrow,
  Plus,
  ScanQrCode,
  SlidersHorizontal,
  Upload,
  UserPlus,
  Users,
} from "@/components/ui/icons";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { PILL_CHIP, PILL_OFF, PillFilter } from "@/components/ui/pill-filter";
import { useInstallmentTabs } from "@/features/contracts/installment-tabs";
import { cn } from "@/lib/utils";
import { fullName } from "./client-form";
import { type BoardFilter, PeopleBoardView } from "./people-board";
import { peopleBoard } from "./people-groups";
import { QrScanDialog } from "./qr-scan";

export function ClientsPage() {
  const canCreate = useCan("clients.create");
  // Перенос из тетради (E2.5, D-121) — только владелец.
  const canImport = useCan("clients.import");
  // Сканировать QR покупателя (E2.8, D-123): и кассир — он стоит у кассы.
  const canScan = useCan("clients.qrScan");
  // «Принять платёж» из меню (5б): ?find=pay — поле поиска в фокусе, подсказка «кому».
  const forPay = (useSearch({ strict: false }) as { find?: string }).find === "pay";
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const [letter, setLetter] = useState<ClientLetterFilter | undefined>(undefined);
  const [hardFirst, setHardFirst] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const clients = useInfiniteQuery(
    clientsQueryOptions(q, { letter, sort: hardFirst ? "letter" : undefined }),
  );
  const items = clients.data?.pages.flatMap((p) => p.items);
  const total = clients.data?.pages[0]?.total ?? 0;
  const letters = clients.data?.pages[0]?.letters;
  const more = useShowMore(items ?? [], LISTS.clientsPreview);
  const listId = useId();
  // «Сейф» (этап 5, D-144): без поиска и фильтра по букве — стопки по людям;
  // поиск, буква и «Все покупатели списком» — прежний список (и люди без договоров).
  const [listMode, setListMode] = useState(false);
  const [boardFilter, setBoardFilter] = useState<BoardFilter>("all");
  const boardMode = !listMode && !q && letter === undefined && !hardFirst;
  const boardQuery = useQuery({ ...peopleBoardQueryOptions(), enabled: boardMode });
  const board = boardQuery.data ? peopleBoard(boardQuery.data.items, businessToday()) : undefined;
  const boardEmpty = board !== undefined && board.people + board.closed.length === 0;

  // Пустой раздел — одна понятная кнопка в карточке «Клиентов пока нет».
  const addEmpty = canCreate ? (
    <Link to={webPath("client-new")} className={buttonVariants({ variant: "primary" })}>
      <Plus className="size-icon-md" aria-hidden="true" />
      {t.clients.add}
    </Link>
  ) : null;
  // 5б «Сейфа»: QR, Excel и «Добавить» — одним меню «+» в шапке, а не тремя кнопками.
  const add =
    canCreate || canImport || canScan ? (
      <AddMenu canCreate={canCreate} canImport={canImport} canScan={canScan} />
    ) : null;

  const hasLetters = Boolean(letters && letters.A + letters.B + letters.V + letters.N > 0);
  const filtersShown = filtersOpen || letter !== undefined || hardFirst;

  // Редизайн 10.11.2026 (§5.1 «Клиенты»): «+ Добавить» — в шапке; фильтры по букве и
  // «Сначала трудные» — за кнопкой в поле поиска; в строке — аватар с буквой, один
  // факт (просрочка или следующий платёж) и остаток справа; телефон — в карточке.
  // Вкладки «Рассрочки | Все клиенты» — только у прежнего списка; у стопок вместо
  // них ссылки внизу (5б «Сейфа»).
  const installmentTabs = useInstallmentTabs();
  const tabs = boardMode ? undefined : installmentTabs;
  return (
    <Page
      title={t.sections.clients.title}
      {...(tabs ? { tabs } : {})}
      // Клиентов нет совсем — кнопка одна, в пустом состоянии с картинкой.
      // В виде стопками — по стопкам (люди с договорами есть, даже если список не пришёл).
      action={
        items !== undefined && items.length === 0 && !q && !letter && (!boardMode || boardEmpty)
          ? null
          : add
      }
    >
      <div className="flex flex-col gap-lg">
        <SearchInput
          className="min-w-0 rounded-full border-hairline pr-xs shadow-card"
          aria-label={t.clients.list.searchLabel}
          placeholder={forPay ? t.clients.list.payPlaceholder : t.clients.list.searchPlaceholder}
          autoFocus={forPay}
          value={text}
          onChange={(e) => setText(e.target.value)}
          {...(hasLetters
            ? {
                suffix: (
                  <IconButton
                    tone={filtersShown ? "brand" : "soft"}
                    label={t.clientMark.filter.legend}
                    aria-expanded={filtersShown}
                    onClick={() => setFiltersOpen((v) => !v)}
                    className="size-touch"
                  >
                    <SlidersHorizontal aria-hidden="true" />
                  </IconButton>
                ),
              }
            : {})}
        />
        {listMode ? (
          <Button
            variant="soft"
            size="sm"
            className="self-start"
            onClick={() => setListMode(false)}
          >
            {t.clients.board.backToBoard}
          </Button>
        ) : null}
        {letters && hasLetters && filtersShown ? (
          <LetterFilter
            counts={letters}
            value={letter}
            onChange={setLetter}
            hardFirst={hardFirst}
            onHardFirst={setHardFirst}
          />
        ) : null}
        {boardMode && !boardEmpty ? (
          board === undefined ? (
            boardQuery.isError ? (
              <ErrorState
                error={boardQuery.error}
                onRetry={() => void boardQuery.refetch()}
                retrying={boardQuery.isFetching}
              />
            ) : (
              <PageSkeleton />
            )
          ) : (
            <>
              <PeopleBoardView board={board} filter={boardFilter} onFilter={setBoardFilter} />
              {boardQuery.data?.truncated ? (
                <p className="px-lg text-small text-mute">{t.clients.board.truncated}</p>
              ) : null}
              <div className="flex flex-wrap gap-sm">
                <Button variant="soft" onClick={() => setListMode(true)}>
                  {t.clients.board.allList}
                </Button>
                {installmentTabs ? (
                  <Link
                    to={webPath("contracts") as string}
                    className={buttonVariants({ variant: "soft" })}
                  >
                    {t.clients.board.contractsList}
                  </Link>
                ) : null}
              </div>
            </>
          )
        ) : items === undefined ? (
          clients.isError ? (
            <ErrorState
              error={clients.error}
              onRetry={() => void clients.refetch()}
              retrying={clients.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : items.length === 0 ? (
          <StateCard
            icon={Users}
            {...(q || letter ? {} : { art: "bags" as const, action: addEmpty })}
            title={q || letter ? t.common.nothingFound : t.sections.clients.empty.title}
          >
            <p>{q || letter ? t.clients.list.notFoundText : t.sections.clients.empty.text}</p>
          </StateCard>
        ) : (
          <>
            <p className="px-lg text-small text-mute" aria-live="polite">
              {t.clients.list.total(total)}
            </p>
            <List id={listId}>
              {more.visible.map((c, i) => (
                <ClientRow key={c.id} c={c} step={Math.min(i, 8)} />
              ))}
            </List>
            {total > LISTS.clientsPreview ? (
              <ShowMoreButton
                open={more.open}
                total={total}
                controls={listId}
                onToggle={more.toggle}
              />
            ) : null}
            {/* Раскрыто — следующие страницы сервера по кнопке, а не все разом (ревью цикла 12). */}
            {more.open && clients.isFetchNextPageError ? (
              <ErrorState
                error={clients.error}
                onRetry={() => void clients.fetchNextPage()}
                retrying={clients.isFetchingNextPage}
              />
            ) : more.open && clients.hasNextPage ? (
              <Button
                variant="soft"
                className="self-start"
                onClick={() => void clients.fetchNextPage()}
                disabled={clients.isFetchingNextPage}
              >
                {clients.isFetchingNextPage ? t.common.loading : t.clients.list.more}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}

/**
 * Строка клиента: аватар с буквой (полное слово — подсказкой и для диктора),
 * имя, один факт — просрочка или следующий платёж; остаток в этом магазине справа.
 */
function ClientRow({ c, step }: { c: ClientListItem; step: number }) {
  const L = t.clients.list;
  const d = c.debt;
  return (
    <ListRow
      step={step}
      link={{ to: webPath("client"), params: { personId: c.id } }}
      leading={<Avatar name={fullName(c)} mark={c.mark} />}
      title={fullName(c)}
      fact={
        <>
          {/* Сколько рассрочек у человека — «Все клиенты» и «Рассрочки» — вкладки раздела «Клиенты». */}
          {d.activeContracts > 0 ? <Fact>{L.active(d.activeContracts)}</Fact> : null}
          {d.overdueKop > 0 ? (
            <Fact tone="danger">{L.overdue(formatRub(BigInt(d.overdueKop)))}</Fact>
          ) : d.remainingKop > 0 ? (
            d.next && d.next.date >= businessToday() ? (
              <Fact>{L.next(formatDayMonthShort(d.next.date))}</Fact>
            ) : null
          ) : (
            <Fact>{L.noDebt}</Fact>
          )}
        </>
      }
      {...(d.remainingKop > 0
        ? {
            amount: (
              <>
                <span className="sr-only">{L.debtLabel(formatRub(BigInt(d.remainingKop)))}</span>
                <span aria-hidden="true">{formatRub(BigInt(d.remainingKop))}</span>
              </>
            ),
          }
        : {})}
    />
  );
}

/** Фильтр по букве со счётчиками, «Сначала трудные» и легенда (цикл 10). */
function LetterFilter({
  counts,
  value,
  onChange,
  hardFirst,
  onHardFirst,
}: {
  counts: { A: number; B: number; V: number; N: number; stop: number };
  value: ClientLetterFilter | undefined;
  onChange: (v: ClientLetterFilter | undefined) => void;
  hardFirst: boolean;
  onHardFirst: (v: boolean) => void;
}) {
  const M = t.clientMark;
  const options: { key: ClientLetterFilter | "all"; label: ReactNode; count: number }[] = [
    { key: "all", label: M.filter.all, count: counts.A + counts.B + counts.V + counts.N },
    ...(["A", "B", "V", "N"] as const).map((l) => ({
      key: l,
      label: <LetterDot letter={l} />,
      count: counts[l],
    })),
    ...(counts.stop > 0
      ? [{ key: "stop" as const, label: M.filter.stop, count: counts.stop }]
      : []),
  ];
  return (
    <div className="flex flex-col gap-sm">
      <PillFilter
        legend={M.filter.legend}
        options={options}
        value={value ?? "all"}
        onChange={(k) => onChange(k === "all" ? undefined : k)}
      >
        <label
          className={cn(
            PILL_CHIP,
            PILL_OFF,
            "has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-soft-ink",
          )}
        >
          <Checkbox
            className="sr-only"
            checked={hardFirst}
            onChange={(e) => onHardFirst(e.target.checked)}
          />
          <ArrowDownWideNarrow className="size-icon-sm" aria-hidden="true" />
          {M.filter.sort}
        </label>
      </PillFilter>
    </div>
  );
}

/** Меню «+» шапки «Покупателей»: добавить покупателя, загрузить из Excel, сканировать QR. */
function AddMenu({
  canCreate,
  canImport,
  canScan,
}: {
  canCreate: boolean;
  canImport: boolean;
  canScan: boolean;
}) {
  const [scan, setScan] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton tone="brand" label={t.clients.addMenu}>
            <Plus aria-hidden="true" />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canCreate ? (
            <DropdownMenuItem asChild>
              <Link to={webPath("client-new")}>
                <UserPlus aria-hidden="true" />
                {t.clients.add}
              </Link>
            </DropdownMenuItem>
          ) : null}
          {canImport ? (
            <DropdownMenuItem asChild>
              <Link to={webPath("client-import")}>
                <Upload aria-hidden="true" />
                {t.clientImport.entry}
              </Link>
            </DropdownMenuItem>
          ) : null}
          {canScan ? (
            <DropdownMenuItem onSelect={() => setScan(true)}>
              <ScanQrCode aria-hidden="true" />
              {t.clientQr.scan.open}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {scan ? <QrScanDialog onClose={() => setScan(false)} /> : null}
    </>
  );
}
