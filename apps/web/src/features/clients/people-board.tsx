// «Покупатели» стопками (этап 5 «Сейфа», D-144, макет ux2/smes/2-people и
// 2-people-late): «Должны магазину», чипы «Все · Просрочка · Сегодня · Ждут
// подписи», стопки «Просрочено» · «Ждут подписи» · «В графике», внизу «Скоро
// закроют» с «Предложить» и свёрнутая строка «Закрыли все договоры».
//
// Цифры — по смыслу стопки (FINANCE.md): в «Просрочено» — просрочено и дни, без
// «осталось», «из», «платёж», «вовремя»; в «Ждут подписи» — взнос и сколько ждём;
// в «В графике» — следующий платёж, у раскрытой — «осталось X из Y», полоска
// платежей и «вовремя N из M». Группы — people-groups.ts.
import { formatRub } from "@rasrochka/core";
import { businessToday, LISTS, webPath } from "@rasrochka/rules";
import { formatDayMonthShort, formatPhoneE164, t } from "@rasrochka/texts";
import { shortGoodsName } from "@rasrochka/views";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useId, useState } from "react";
import { useCan } from "@/access/can";
import type { ContractListItem } from "@/api/adapter";
import { CardStack, hueOf, type StackCard } from "@/components/card-stack";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { BigMoney, Money } from "@/components/stack-money";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  Phone,
  TriangleAlert,
} from "@/components/ui/icons";
import { List } from "@/components/ui/list-row";
import { PILL_CHIP, PILL_OFF, PILL_ON, PillFilter } from "@/components/ui/pill-filter";
import { Tag } from "@/components/ui/tag";
import { ContractRow } from "@/features/contracts/contract-row";
import { cn } from "@/lib/utils";
import { fullName } from "./client-form";
import { CONTRACT_SORTS, type ContractSort, sortContracts } from "./contract-sort";
import type { BoardPerson, ClosedPerson, PeopleBoard } from "./people-groups";

const B = t.clients.board;
const D = t.today.web.day;
const rub = (kop: number) => formatRub(BigInt(kop));
const name = (c: { lastName: string; firstName: string }) => `${c.firstName} ${c.lastName}`;
/** Товары одной строкой; нет товара — строки нет (5б: «Без товаров» убрано). */
const goodsLine = (p: BoardPerson) =>
  p.goods.length > 0 ? p.goods.map(shortGoodsName).join(", ") : undefined;

/** Имя раскрытой карточки — ссылка в карточку покупателя (5б, вместо отдельной ссылки). */
const toPerson = (personId: string) => (title: ReactNode, className: string) => (
  <Link to={webPath("client")} params={{ personId }} className={className}>
    {title}
  </Link>
);

export type BoardFilter = "all" | "late" | "today" | "pending";

/** Дней между двумя днями «ГГГГ-ММ-ДД». */
const daysBetween = (from: string, to: string) =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));

/** «По делам» — стопки; остальное — лента рассрочек в этом порядке (D-156). */
export type BoardSort = "board" | ContractSort;

/** Рассрочки под чипом — тем же правилом, что люди в стопках (people-groups.ts). */
function inFilter(c: ContractListItem, filter: BoardFilter, today: string): boolean {
  if (filter === "all") return true;
  if (filter === "pending") return c.status === "awaiting_signature";
  if (c.status !== "active") return false;
  if (filter === "late") return c.overdueKop > 0;
  return c.overdueKop === 0 && c.nextDueDate !== null && c.nextDueDate <= today;
}

/** Меню порядка — пилюлей в ряду чипов: «⇅ По делам». */
function SortMenu({ value, onChange }: { value: BoardSort; onChange: (s: BoardSort) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          PILL_CHIP,
          "shrink-0 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand",
          value === "board" ? PILL_OFF : PILL_ON,
        )}
      >
        <ArrowDownWideNarrow className="size-icon-sm" aria-hidden="true" />
        <span className="sr-only">{B.sortLegend}: </span>
        {B.sort[value]}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{B.sortLegend}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as BoardSort)}>
          {(["board", ...CONTRACT_SORTS] as const).map((k) => (
            <DropdownMenuRadioItem key={k} value={k}>
              {B.sort[k]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PeopleBoardView({
  board,
  items,
  filter,
  onFilter,
  sort = "board",
  onSort,
}: {
  board: PeopleBoard;
  /** Рассрочки стопок — для ленты. */
  items?: readonly ContractListItem[];
  filter: BoardFilter;
  onFilter: (f: BoardFilter) => void;
  sort?: BoardSort;
  onSort?: (s: BoardSort) => void;
}) {
  const today = businessToday();
  // Режим «Просрочка» (5б): в шапке — сколько просрочено у этих людей.
  const lateKop = board.late.reduce((sum, p) => sum + p.overdueKop, 0);
  const lateStack = (
    <BoardSection title={B.lateTitle} count={board.late.length}>
      <CardStack label={B.lateTitle} cards={board.late.map(lateCard)} />
    </BoardSection>
  );
  return (
    <div className="flex flex-col gap-xl">
      <p className="px-xxs text-small text-mute">
        {B.people(board.people)}
        {filter === "late" && lateKop > 0 ? (
          <>
            {" · "}
            <span data-money className="whitespace-nowrap">
              {D.lateWord}{" "}
              <span className="text-body-strong text-danger-ink tabular">{rub(lateKop)}</span>
            </span>
          </>
        ) : board.owedKop > 0 ? (
          <>
            {" · "}
            <span data-money className="whitespace-nowrap">
              {B.owedLabel}{" "}
              <span className="text-body-strong text-ink tabular">{rub(board.owedKop)}</span>
            </span>
          </>
        ) : null}
      </p>
      {/* Чипы прокручиваются вбок, порядок — всегда на виду справа. */}
      <div className="flex items-center gap-sm">
        <div className="min-w-0 flex-1">
          <PillFilter
            row
            legend={B.chipsLegend}
            value={filter}
            onChange={onFilter}
            options={[
              { key: "all", label: B.chipAll },
              { key: "late", label: B.chipLate, count: board.late.length },
              { key: "today", label: B.chipToday, count: board.today.length },
              { key: "pending", label: B.chipPending, count: board.pending.length },
            ]}
          />
        </div>
        {onSort && items ? <SortMenu value={sort} onChange={onSort} /> : null}
      </div>
      {sort !== "board" && items ? (
        <ContractFeed
          items={sortContracts(
            items.filter((c) => inFilter(c, filter, today)),
            sort,
          )}
          today={today}
        />
      ) : filter === "late" ? (
        board.late.length > 0 ? (
          lateStack
        ) : (
          <Empty />
        )
      ) : filter === "today" ? (
        board.today.length > 0 ? (
          <BoardSection title={B.todayTitle} count={board.today.length}>
            <CardStack
              label={B.todayTitle}
              cards={board.today.map((p) => scheduleCard(p, today))}
            />
          </BoardSection>
        ) : (
          <Empty />
        )
      ) : filter === "pending" ? (
        board.pending.length > 0 ? (
          <BoardSection title={B.pendingTitle} count={board.pending.length}>
            <CardStack
              label={B.pendingTitle}
              cards={board.pending.map((p) => pendingCard(p, today))}
            />
          </BoardSection>
        ) : (
          <Empty />
        )
      ) : (
        <>
          {board.late.length > 0 ? lateStack : null}
          {board.pending.length > 0 ? (
            <BoardSection title={B.pendingTitle} count={board.pending.length}>
              <CardStack
                label={B.pendingTitle}
                cards={board.pending.map((p) => pendingCard(p, today))}
              />
            </BoardSection>
          ) : null}
          {/* 5б: «Скоро закроют» — выше «В графике» (к ним есть дело: предложить новое);
              в «В графике» все свёрнуты — раскрытая доставалась случайному человеку. */}
          {board.soon.length > 0 ? <SoonList people={board.soon} /> : null}
          {board.schedule.length > 0 ? (
            <BoardSection title={B.scheduleTitle} count={board.schedule.length}>
              <CardStack
                label={B.scheduleTitle}
                open="none"
                cards={board.schedule.map((p) => scheduleCard(p, today))}
              />
            </BoardSection>
          ) : null}
          {board.closed.length > 0 ? <ClosedRow people={board.closed} /> : null}
        </>
      )}
    </div>
  );
}

/** Лента рассрочек: строка — ContractRow (ближайший платёж, отрезки, остаток). */
function ContractFeed({ items, today }: { items: readonly ContractListItem[]; today: string }) {
  const more = useShowMore(items, LISTS.contractsPreview);
  const listId = useId();
  if (items.length === 0) return <Empty />;
  return (
    <div className="flex flex-col gap-sm">
      <p className="px-xxs text-small text-mute" aria-live="polite">
        {B.listCount(items.length)}
      </p>
      <List id={listId}>
        {more.visible.map((c, i) => (
          <ContractRow key={c.id} c={c} today={today} step={Math.min(i, 8)} />
        ))}
      </List>
      {items.length > LISTS.contractsPreview ? (
        <ShowMoreButton
          open={more.open}
          total={items.length}
          controls={listId}
          onToggle={more.toggle}
        />
      ) : null}
    </div>
  );
}

function Empty() {
  return <p className="px-xxs py-lg text-body text-mute">{B.emptyFilter}</p>;
}

function BoardSection({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  const headId = useId();
  return (
    <section aria-labelledby={headId} className="flex min-w-0 flex-col gap-md">
      <div className="flex items-baseline justify-between gap-md px-xxs">
        <h2 id={headId} className="min-w-0 text-heading">
          {title}
          <span className="sr-only"> · {B.people(count)}</span>
        </h2>
        <span aria-hidden="true" className="shrink-0 text-small text-mute tabular">
          {B.people(count)}
        </span>
      </div>
      {children}
    </section>
  );
}

/** Позвонить — низ каждой раскрытой карточки; карточка покупателя — по имени в шапке. */
function Contact({ p, extra }: { p: BoardPerson; extra?: ReactNode }) {
  const phone = p.client.phone;
  const who = name(p.client);
  return (
    <div className="flex flex-wrap items-center gap-sm">
      {extra}
      {phone ? (
        <IconButton asChild label={t.today.callLabel(`${who} ${formatPhoneE164(phone)}`)}>
          <a href={`tel:${phone}`}>
            <Phone aria-hidden="true" />
          </a>
        </IconButton>
      ) : null}
    </div>
  );
}

/** «Просрочено» — то же, что на «Сегодня»: просрочено X ₽, крупно «N дн.», товар. */
function lateCard(p: BoardPerson): StackCard {
  const days = D.days(p.overdueDays);
  const spoken = <span className="sr-only">{D.daysSpoken(p.overdueDays)}</span>;
  return {
    id: p.personId,
    tone: "late",
    title: name(p.client),
    nameLink: toPerson(p.personId),
    amount: <Money label={D.lateWord} kop={p.overdueKop} tone="danger" />,
    note: (
      <span className="whitespace-nowrap text-body-strong text-danger-ink tabular">
        <span aria-hidden="true">{days}</span>
        {spoken}
      </span>
    ),
    openAside: (
      <Tag tone="danger" className="shrink-0 gap-xxs text-small-strong tabular">
        <TriangleAlert className="size-icon-sm" aria-hidden="true" />
        <span aria-hidden="true">{days}</span>
        {spoken}
      </Tag>
    ),
    sub: goodsLine(p),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          <BigMoney label={D.lateLabel} kop={p.overdueKop} late />
          <div data-money className="flex min-w-0 flex-col items-end gap-xxs text-right">
            <span className="text-small text-mute">{D.lastPaid}</span>
            <span className="text-body-strong text-ink tabular">
              {p.lastPaidOn
                ? D.lastPaidLine(formatDayMonthShort(p.lastPaidOn), rub(p.lastPaidKop ?? 0))
                : D.neverPaid}
            </span>
          </div>
        </div>
        <Contact p={p} />
      </>
    ),
  };
}

/** «Ждут подписи»: взнос и сколько дней ждём; в раскрытой — к договору. */
function pendingCard(p: BoardPerson, today: string): StackCard {
  const days = p.waitingSince ? daysBetween(p.waitingSince, today) : 0;
  const contract = p.rows.find((r) => r.status === "awaiting_signature");
  return {
    id: p.personId,
    tone: "pending",
    title: name(p.client),
    nameLink: toPerson(p.personId),
    ...(p.downKop > 0 ? { amount: <Money label={B.downWord} kop={p.downKop} /> } : {}),
    note: (
      <span className="whitespace-nowrap text-warning-ink">
        <span aria-hidden="true">{B.waitingDays(days)}</span>
        <span className="sr-only">{B.waitingSpoken(days)}</span>
      </span>
    ),
    sub: goodsLine(p),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          {p.downKop > 0 ? <Money label={B.downWord} kop={p.downKop} /> : null}
          <span className="text-small text-warning-ink">{B.waitingSpoken(days)}</span>
        </div>
        <Contact
          p={p}
          extra={
            contract ? (
              <Link
                to={webPath("contract")}
                params={{ contractId: contract.id }}
                className={buttonVariants({ variant: "soft", size: "sm" })}
              >
                {B.toContract}
              </Link>
            ) : null
          }
        />
      </>
    ),
  };
}

/** «В графике»: следующий платёж; в раскрытой — осталось из, полоска, «вовремя N из M». */
function scheduleCard(p: BoardPerson, today: string): StackCard {
  const next = p.next;
  const nextDay = next
    ? next.date === today
      ? D.todayWord
      : formatDayMonthShort(next.date)
    : null;
  const paid = Math.max(0, p.paymentsTotal - p.paymentsLeft);
  return {
    id: p.personId,
    tone: hueOf(p.section, p.number),
    title: name(p.client),
    nameLink: toPerson(p.personId),
    ...(next
      ? {
          amount: (
            <span className="text-body-strong text-ink tabular whitespace-nowrap">
              {rub(next.kop)}
            </span>
          ),
          note: <span className="whitespace-nowrap">{B.nextNote(nextDay as string)}</span>,
        }
      : {}),
    sub: goodsLine(p),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          <div className="flex min-w-0 flex-col gap-xxs">
            <BigMoney label={B.leftLabel} kop={p.remainingKop} />
            <span className="text-small text-mute tabular">{B.ofTotal(rub(p.scheduleKop))}</span>
          </div>
          {next ? (
            <div className="flex min-w-0 flex-col items-end gap-xxs text-right">
              <span className="text-small text-mute">{B.nextNote(nextDay as string)}</span>
              <span className="text-body-strong text-ink tabular">{rub(next.kop)}</span>
            </div>
          ) : null}
        </div>
        {p.paymentsTotal > 0 ? (
          <div role="img" aria-label={B.barLabel(paid, p.paymentsTotal)} className="flex gap-xxs">
            {Array.from({ length: p.paymentsTotal }, (_, i) => (
              <span
                key={i}
                className={cn("h-1 flex-1 rounded-full", i < paid ? "bg-good" : "bg-hairline")}
              />
            ))}
          </div>
        ) : null}
        {p.onTime.due > 0 ? (
          <p className="flex items-center gap-xs text-small text-good-ink">
            <Check className="size-icon-sm" aria-hidden="true" />
            {B.onTime(p.onTime.kept, p.onTime.due)}
          </p>
        ) : null}
        <Contact p={p} />
      </>
    ),
  };
}

/** «Скоро закроют»: имя, «осталось 1 платёж» и «Предложить» — новый договор этому человеку. */
function SoonList({ people }: { people: readonly BoardPerson[] }) {
  const canCreate = useCan("contracts.create");
  return (
    <BoardSection title={B.soonTitle} count={people.length}>
      <ul className="flex flex-col gap-sm">
        {people.map((p) => (
          <li
            key={p.personId}
            className="flex items-center gap-md rounded-lg border border-hairline bg-surface px-md py-sm"
          >
            <Avatar name={fullName(p.client)} mark={p.client.mark} />
            <div className="flex min-w-0 flex-1 flex-col">
              <Link
                to={webPath("client")}
                params={{ personId: p.personId }}
                className="truncate text-body-strong text-ink hover:underline"
              >
                {name(p.client)}
              </Link>
              <span className="text-small text-mute">{B.paymentsLeft(p.paymentsLeft)}</span>
            </div>
            {canCreate ? (
              <Link
                to={webPath("contract-new")}
                search={{ client: p.personId, step: "goods" }}
                aria-label={B.offerLabel(name(p.client))}
                className={buttonVariants({ variant: "soft", size: "sm" })}
              >
                {B.offer}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </BoardSection>
  );
}

/** Одна свёрнутая строка «Закрыли все договоры · N чел.»; нажатие раскрывает список. */
function ClosedRow({ people }: { people: readonly ClosedPerson[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const shown = people.slice(0, 2).map((p) => name(p.client));
  return (
    <section className="flex flex-col gap-sm rounded-lg border border-hairline bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-md rounded-lg px-md py-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Check className="size-icon-md shrink-0 text-good-ink" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-strong text-ink">
            {B.closedTitle}{" "}
            <span className="text-small text-mute tabular">{B.people(people.length)}</span>
          </span>
          <span className="truncate text-small text-mute">
            {B.closedNames(shown, people.length - shown.length)}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "size-icon-md shrink-0 text-mute transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <ul id={id} className="flex flex-col px-md pb-sm">
          {people.map((p) => (
            <li key={p.personId}>
              <Link
                to={webPath("client")}
                params={{ personId: p.personId }}
                className="flex min-h-touch items-center text-body text-ink hover:underline"
              >
                {name(p.client)}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div id={id} hidden />
      )}
    </section>
  );
}
