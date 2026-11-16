// Первый экран карточки покупателя в «Сейфе» (этап 6, D-144/D-146, FINANCE.md §3,
// макет ux2/smes/3-person): ответ «давать ли ещё товар» с тремя плитками,
// «Получить сейчас» с составом суммы и «Принять X ₽», подсказка «сколько можно
// дать» и договоры стопкой. Цифры и слова решает buyerView (packages/views),
// здесь — только вид. Обещаний (этап 7) и журнала разговоров пока нет.
import { formatRub } from "@rasrochka/core";
import { webPath } from "@rasrochka/rules";
import { formatDateNear, formatDayMonthShort, t } from "@rasrochka/texts";
import { type BuyerView, shortGoodsName } from "@rasrochka/views";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { ContractListItem } from "@/api/adapter";
import { CardStack, hueOf, type StackCard } from "@/components/card-stack";
import { BigMoney, Money } from "@/components/stack-money";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowRight, Check, CircleCheck, Clock, TriangleAlert } from "@/components/ui/icons";
import { HeroAmount } from "@/components/ui/money-hero";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/utils";

const B = t.clients.buyer;
const D = t.today.web.day;
const rub = (kop: number) => formatRub(BigInt(kop));

const TONE_INK = {
  danger: "text-danger-ink",
  warn: "text-warning-ink",
  good: "text-good-ink",
  neutral: "text-mute",
} as const;

/** Что принять: договор и сумма по умолчанию (окно приёма открывает страница). */
export interface AcceptAsk {
  contractId: string;
  kop: number;
}

// ——— Давать ли ещё товар ———

export function VerdictPanel({ view }: { view: BuyerView }) {
  const v = view.verdict;
  const tiles = view.tiles;
  const Icon = v.tone === "good" ? CircleCheck : v.tone === "neutral" ? Clock : TriangleAlert;
  return (
    <section
      aria-labelledby="verdict-title"
      data-tone={v.tone}
      className="rise tone-panel flex flex-col gap-md p-lg"
    >
      <p className={cn("flex items-center gap-xs text-small-strong", TONE_INK[v.tone])}>
        <Icon className="size-icon-sm shrink-0" aria-hidden="true" />
        {B.verdictLabel}
      </p>
      <h2 id="verdict-title" className="-mt-xs text-title text-ink text-balance">
        {v.title}
      </h2>
      {v.reason ? <p className="text-body text-ink">{v.reason}</p> : null}
      {/* Плиток 3 или 4: в ряд, сколько влезает по ширине в rem — крупный шрифт переносит. */}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(var(--size-tile-min),1fr))] gap-sm">
        <Tile label={B.tiles.lastPaid}>
          {tiles.lastPaid ? (
            <>
              <Value>{formatDayMonthShort(tiles.lastPaid.on)}</Value>
              <Note>
                {rub(tiles.lastPaid.kop)} · {B.tiles.daysAgo(tiles.lastPaid.daysAgo)}
              </Note>
            </>
          ) : (
            <Value>{B.tiles.lastPaidNone}</Value>
          )}
        </Tile>
        <Tile label={B.tiles.onTime}>
          <Value
            className={
              tiles.onTime.due > 0 && tiles.onTime.kept < tiles.onTime.due ? "text-warning-ink" : ""
            }
          >
            {B.tiles.onTimeValue(tiles.onTime.kept, tiles.onTime.due)}
          </Value>
          <Note>{B.tiles.onTimeNote}</Note>
        </Tile>
        {tiles.monthlyCount > 0 ? (
          <Tile label={B.tiles.monthly}>
            <Value>{rub(tiles.monthlyKop)}</Value>
            <Note>{B.tiles.monthlyNote(tiles.monthlyCount)}</Note>
          </Tile>
        ) : null}
        {tiles.owes ? (
          <Tile label={B.tiles.owes}>
            <Value>{rub(tiles.owes.kop)}</Value>
            <Note>{B.tiles.owesNote(tiles.owes.count)}</Note>
          </Tile>
        ) : null}
      </dl>
    </section>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-money className="tone-tile flex min-w-0 flex-col gap-xxs p-md">
      <dt className="text-caption text-mute">{label}</dt>
      <dd className="flex flex-col gap-xxs">{children}</dd>
    </div>
  );
}
const Value = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("text-body-strong text-ink tabular", className)}>{children}</span>
);
const Note = ({ children }: { children: ReactNode }) => (
  <span className="text-caption text-mute tabular">{children}</span>
);

// ——— Получить сейчас ———

export function NowPanel({
  view,
  goodsOf,
  onAccept,
}: {
  view: BuyerView;
  /** Короткое название товара договора — для кнопок, когда договоров с долгом несколько. */
  goodsOf: (contractId: string) => string;
  /** Нет права принимать — null: суммы видны, кнопок нет. */
  onAccept: ((ask: AcceptAsk) => void) | null;
}) {
  const now = view.now;
  if (now.kop === 0) {
    // Ничего не должен сейчас — спокойная строка со следующим платежом.
    return (
      <section
        aria-labelledby="now-title"
        data-tone="good"
        className="rise tone-panel flex items-start gap-md p-lg [--rise-step:1]"
      >
        <CircleCheck className="mt-xxs size-icon-md shrink-0 text-good-ink" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-xxs">
          <h2 id="now-title" className="text-body-strong text-ink">
            {B.now.calm}
          </h2>
          <p className="text-small text-mute">
            {now.next
              ? B.now.calmNext(rub(now.next.kop), formatDayMonthShort(now.next.date))
              : B.now.calmNone}
          </p>
        </div>
      </section>
    );
  }
  const single = now.payers.length === 1 ? now.payers[0] : undefined;
  return (
    <section
      aria-labelledby="now-title"
      data-tone={now.overdueKop > 0 ? "danger" : "warn"}
      className="rise tone-panel flex flex-col gap-md p-lg [--rise-step:1]"
    >
      <div data-money className="flex flex-col gap-xxs">
        <h2 id="now-title" className="text-small text-mute">
          {B.now.title}
        </h2>
        <HeroAmount kop={BigInt(now.kop)} className="text-ink" />
      </div>
      <ul className="flex flex-col divide-y divide-hairline text-small">
        {now.overdueKop > 0 ? (
          <Part
            label={B.now.late(now.overdueDays, formatDayMonthShort(now.oldestDue as string))}
            kop={now.overdueKop}
            late
          />
        ) : null}
        {now.graceKop > 0 ? <Part label={B.now.grace} kop={now.graceKop} /> : null}
        {now.todayKop > 0 ? <Part label={B.now.today} kop={now.todayKop} /> : null}
      </ul>
      {onAccept ? (
        single ? (
          <div className="flex flex-col gap-sm">
            <Button
              size="default"
              className="w-full"
              onClick={() => onAccept({ contractId: single.id, kop: single.dueNowKop })}
            >
              {B.now.accept(rub(single.dueNowKop))}
            </Button>
            {now.part !== null || now.withNext !== null ? (
              <div className="flex flex-col gap-xs">
                <span className="text-small text-mute">{B.now.other}</span>
                <div className="grid grid-cols-2 gap-sm">
                  {now.part !== null ? (
                    <Option
                      kop={now.part}
                      note={B.now.part}
                      onClick={() => onAccept({ contractId: single.id, kop: now.part as number })}
                    />
                  ) : null}
                  {now.withNext !== null ? (
                    <Option
                      kop={now.withNext.kop}
                      note={B.now.withMonth(now.withNext.month)}
                      onClick={() =>
                        onAccept({
                          contractId: single.id,
                          kop: (now.withNext as { kop: number }).kop,
                        })
                      }
                    />
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-sm">
            {now.payers.map((p) => (
              <Button
                key={p.id}
                variant="soft"
                className="w-full justify-between"
                onClick={() => onAccept({ contractId: p.id, kop: p.dueNowKop })}
              >
                {B.now.acceptFor(rub(p.dueNowKop), goodsOf(p.id))}
              </Button>
            ))}
          </div>
        )
      ) : null}
    </section>
  );
}

function Part({ label, kop, late = false }: { label: string; kop: number; late?: boolean }) {
  return (
    <li data-money className="flex items-baseline justify-between gap-md py-xs">
      <span className="min-w-0 text-ink">{label}</span>
      <span
        className={cn("shrink-0 text-body-strong tabular", late ? "text-danger-ink" : "text-ink")}
      >
        {rub(kop)}
      </span>
    </li>
  );
}

function Option({ kop, note, onClick }: { kop: number; note: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-money
      className="tone-tile flex min-h-touch cursor-pointer items-baseline justify-center gap-xs px-md py-sm outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="text-body-strong text-ink tabular">{rub(kop)}</span>
      <span className="text-caption text-mute">{note}</span>
    </button>
  );
}

// ——— Сколько можно дать ———

export function LimitPanel({ view }: { view: BuyerView }) {
  const limit = view.limit;
  if (limit.kind === "none") return null;
  return (
    <section
      aria-labelledby="limit-title"
      className="rise card flex flex-col gap-md p-lg [--rise-step:2]"
    >
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <h2 id="limit-title" className="text-body-strong text-ink">
          {B.limit.title}
        </h2>
        <Tag tone="warning" className="text-caption">
          {B.limit.hint}
        </Tag>
      </div>
      {limit.kind === "late" ? (
        <p className="text-body text-danger-ink">{B.limit.late(rub(limit.kop))}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-md">
            <LimitFact
              label={B.limit.without}
              value={limit.without ? B.limit.upTo(rub(limit.without.kop)) : B.limit.no}
              note={
                limit.without
                  ? limit.without.like
                    ? B.limit.like(shortGoodsName(limit.without.like))
                    : null
                  : limit.withoutWhy
              }
            />
            <LimitFact
              label={B.limit.with}
              value={limit.withDown ? B.limit.upTo(rub(limit.withDown.kop)) : B.limit.yours}
              note={limit.withDown?.like ? B.limit.like(shortGoodsName(limit.withDown.like)) : null}
            />
          </dl>
          <p className="border-t border-hairline pt-sm text-caption text-mute">
            {limit.without ? B.limit.rule : B.limit.ruleNoClosed}
          </p>
        </>
      )}
    </section>
  );
}

function LimitFact({ label, value, note }: { label: string; value: string; note: string | null }) {
  return (
    <div data-money className="flex min-w-0 flex-col gap-xxs">
      <dt className="text-caption text-mute">{label}</dt>
      <dd className="flex flex-col gap-xxs">
        <span className="text-body-strong text-ink tabular">{value}</span>
        {note ? <span className="text-caption text-mute">{note}</span> : null}
      </dd>
    </div>
  );
}

// ——— Договоры стопкой ———

const OPEN = new Set(["active"]);
const PENDING = new Set(["awaiting_signature", "draft"]);

/** Сверху закрытые (свёрнуты), ниже ждут подписи, внизу открытые — последний раскрыт. */
export function ContractsStack({
  contracts,
  view,
  today,
}: {
  contracts: readonly ContractListItem[];
  view: BuyerView;
  today: string;
}) {
  const rank = (c: ContractListItem) => (OPEN.has(c.status) ? 2 : PENDING.has(c.status) ? 1 : 0);
  const shown = contracts
    .filter((c) => c.status !== "cancelled")
    .slice()
    .sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt));
  const cards = shown.map((c) => contractCard(c, today));
  return (
    <section aria-labelledby="contracts-title" className="flex flex-col gap-md pt-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <h2 id="contracts-title" className="text-heading text-ink">
          {B.contracts.title}
        </h2>
        <span className="text-small text-mute">
          {B.contracts.counts(view.counts.open, view.counts.closed)}
        </span>
      </div>
      <CardStack cards={cards} label={B.contracts.title} />
    </section>
  );
}

const toContract = (contractId: string) => (title: ReactNode, className: string) => (
  <Link to={webPath("contract")} params={{ contractId }} className={className}>
    {title}
  </Link>
);

function contractCard(c: ContractListItem, today: string): StackCard {
  const title = c.goods ? shortGoodsName(c.goods.name) : c.number;
  const taken = formatDateNear(c.createdAt.slice(0, 10), today.slice(0, 4));
  // Товара нет — номер уже в заголовке, второй раз не пишем.
  const sub = c.goods ? B.contracts.taken(c.number, taken) : B.contracts.takenOnly(taken);
  const more = (
    <Link
      to={webPath("contract")}
      params={{ contractId: c.id }}
      className={cn(buttonVariants({ variant: "soft", size: "sm" }), "self-start")}
    >
      {B.contracts.toContract}
      <ArrowRight className="size-icon-sm" aria-hidden="true" />
    </Link>
  );
  if (c.status === "completed" || c.status === "returned" || c.status === "written_off") {
    return {
      id: c.id,
      tone: "closed",
      title,
      sub,
      amount: <span className="text-small-strong text-good-ink">{B.contracts.closed}</span>,
      ...(c.onTime.due > 0
        ? { note: <span>{B.contracts.closedNote(c.onTime.kept, c.onTime.due)}</span> }
        : {}),
      nameLink: toContract(c.id),
      body: more,
    };
  }
  if (PENDING.has(c.status)) {
    return {
      id: c.id,
      tone: "pending",
      title,
      sub,
      amount: (
        <span className="text-small-strong text-warning-ink">
          {c.status === "draft" ? B.contracts.draft : B.contracts.pending}
        </span>
      ),
      nameLink: toContract(c.id),
      body: more,
    };
  }
  const late = c.overdueKop > 0;
  const paid = Math.max(0, c.paymentsTotal - c.paymentsLeft);
  const after = c.after;
  const nextDay = after
    ? after.date === today
      ? D.todayWord
      : formatDayMonthShort(after.date)
    : null;
  return {
    id: c.id,
    tone: late ? "late" : hueOf(c.goods?.section, c.number),
    title,
    sub,
    amount: late ? (
      <Money label={B.contracts.late} kop={c.overdueKop} tone="danger" />
    ) : (
      <Money label={B.contracts.left} kop={c.remainingKop} />
    ),
    ...(late
      ? { note: <span className="text-danger-ink tabular">{D.days(c.overdueDays)}</span> }
      : after
        ? { note: <span>{`${B.contracts.next} ${nextDay}`}</span> }
        : {}),
    ...(late
      ? {
          openAside: (
            <Tag tone="danger" className="shrink-0 gap-xxs text-small-strong tabular">
              <TriangleAlert className="size-icon-sm" aria-hidden="true" />
              {D.days(c.overdueDays)}
            </Tag>
          ),
        }
      : {}),
    nameLink: toContract(c.id),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          <div className="flex min-w-0 flex-col gap-xxs">
            <BigMoney label={B.contracts.remaining} kop={c.remainingKop} />
            <span className="text-small text-mute tabular">
              {B.contracts.of(rub(c.totalKop - c.downKop))}
            </span>
          </div>
          {late ? (
            <Money label={B.contracts.late} kop={c.overdueKop} tone="danger" />
          ) : after ? (
            <Money label={`${B.contracts.next} ${nextDay}`} kop={after.kop} />
          ) : null}
        </div>
        {c.paymentsTotal > 0 ? (
          <div className="flex flex-col gap-xs">
            <div
              role="img"
              aria-label={B.contracts.paidOf(paid, c.paymentsTotal)}
              className="flex gap-xxs"
            >
              {Array.from({ length: c.paymentsTotal }, (_, i) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: деления полоски — по номеру платежа
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    i < paid ? "bg-good" : late && i === paid ? "bg-danger" : "bg-hairline",
                  )}
                />
              ))}
            </div>
            <span className="flex items-center gap-xs text-small text-mute">
              {c.onTime.due > 0 && c.onTime.kept === c.onTime.due ? (
                <Check className="size-icon-sm text-good-ink" aria-hidden="true" />
              ) : null}
              {B.contracts.paidOf(paid, c.paymentsTotal)}
            </span>
          </div>
        ) : null}
        {more}
      </>
    ),
  };
}
