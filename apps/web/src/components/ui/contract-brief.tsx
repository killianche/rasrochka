// Коротко о договоре в строке списка (11.11.2026, просьба владельца): что
// купили и шкала «был платёж → следующий». Один кусок для «С кого начинать»,
// «Ждём сегодня», «Рассрочек» и карточки клиента — правка здесь меняет все.
//
// Шкала: левый край — последний платёж (не платил — день оформления), правый —
// следующий срок, заливка — сколько времени прошло. Ближе к сроку — жёлтая,
// срок прошёл — красная во всю длину. Заливка вырастает при открытии.
import { daysBetween } from "@rasrochka/rules";
import { formatDayMonthShort, t } from "@rasrochka/texts";
import { cn } from "@/lib/utils";

const B = t.contracts.brief;

/** «Холодильник LG · 3 товара» — одна строка, длинное обрезается многоточием. */
export function GoodsLine({
  goods,
  className,
}: {
  goods: { name: string; count: number } | null;
  className?: string;
}) {
  if (!goods) return null;
  const text = B.goods(goods.name, goods.count);
  return (
    <span className={cn("block min-w-0 truncate text-small text-mute", className)} title={text}>
      {text}
    </span>
  );
}

/** Доля пути к сроку: 0 — только заплатил, 1 — срок сегодня или прошёл. */
export function payProgress(start: string, next: string, today: string): number {
  const span = daysBetween(start, next);
  if (span <= 0) return today >= next ? 1 : 0;
  return Math.min(1, Math.max(0, daysBetween(start, today) / span));
}

export function PayMeter({
  lastPaidOn,
  nextDueDate,
  startedOn,
  today,
  className,
}: {
  lastPaidOn: string | null;
  /** Ближайший неоплаченный срок; нет — шкалы нет (погашен). */
  nextDueDate: string | null;
  /** Начало шкалы, если платежей ещё не было (день оформления). */
  startedOn?: string | null;
  today: string;
  className?: string;
}) {
  if (!nextDueDate) return null;
  const start = lastPaidOn ?? startedOn ?? null;
  const late = nextDueDate < today;
  const share = late ? 1 : start ? payProgress(start, nextDueDate, today) : 0.5;
  const tone = late ? "bg-danger" : share >= 0.75 ? "bg-tone-warning" : "bg-brand";
  const last = lastPaidOn ? formatDayMonthShort(lastPaidOn) : null;
  const next = formatDayMonthShort(nextDueDate);
  return (
    <span
      className={cn("flex min-w-0 flex-col gap-xxs", className)}
      role="img"
      aria-label={B.spoken(last, next, late)}
    >
      <span
        aria-hidden="true"
        className="relative block h-staff-bar overflow-hidden rounded-full bg-surface-2"
      >
        <span
          className={cn("bar-fill absolute inset-y-0 left-0 rounded-full", tone)}
          style={{ width: `${Math.max(4, Math.round(share * 100))}%` }}
        />
      </span>
      <span
        aria-hidden="true"
        className="flex justify-between gap-sm text-caption text-mute tabular whitespace-nowrap"
      >
        <span>{last ? B.paid(last) : B.neverPaid}</span>
        <span className={cn(late && "text-danger-ink")}>
          {late ? B.dueWas(next) : B.next(next)}
        </span>
      </span>
    </span>
  );
}
