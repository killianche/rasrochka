// Картинки графика (цикл 10): из чего состоит лента точек и полоса оплаты,
// какие точки, подпись для экранного диктора. Чистые функции — веб и
// приложения только рисуют (apps/web/src/components/charts,
// packages/ui-native/src/rasrochka). Цвет точки — тон packages/tokens, тот же,
// что у буквы клиента: вовремя = А, с опозданием = Б, просрочен = В.
//
// Деньги — как в сверке цикла 9 (Р-14…Р-16): «оплачено» — только деньгами (без
// прощённого), отменённый и возвращённый договор не «должен».
import { formatDate, formatMonthShort, t } from "@rasrochka/texts";
import { formatRub } from "../format";

/** Строка графика — как её отдаёт API (кабинет и приложение покупателя). */
export interface ScheduleRowInput {
  seq: number;
  dueDate: string;
  amountKop: number;
  paidKop: number;
  waivedKop: number;
  /** paid | due | overdue | upcoming — считает база. */
  status: string;
  /** Дней опоздания после льготных: у оплаченной — на день оплаты, у неоплаченной — сейчас. */
  lateDays: number | null;
  /** Строка нового графика после отсрочки (версия > 1). */
  moved: boolean;
}

export type ContractVisualState =
  | "active"
  | "completed"
  | "cancelled"
  | "returned"
  | "written_off"
  | "draft"
  | "awaiting_signature";

export const DOT_KINDS = [
  "paid",
  "paidLate",
  "partial",
  "overdue",
  "today",
  "upcoming",
  "forgiven",
  "cancelled",
] as const;
export type DotKind = (typeof DOT_KINDS)[number];

/** Тон точки (packages/tokens TONES). */
export const DOT_TONE = {
  paid: "good",
  paidLate: "warning",
  partial: "warning",
  overdue: "danger",
  today: "pending",
  upcoming: "neutral",
  forgiven: "neutral",
  cancelled: "neutral",
} as const satisfies Record<DotKind, "good" | "warning" | "danger" | "pending" | "neutral">;

export interface PaymentDot {
  seq: number;
  kind: DotKind;
  tone: (typeof DOT_TONE)[DotKind];
  moved: boolean;
  dueDate: string;
  amountKop: number;
  /** «5 октября 2026 г. — 6 000 ₽, просрочен». */
  label: string;
}

const settled = (r: ScheduleRowInput) => r.paidKop + r.waivedKop >= r.amountKop;
const closedState = (s: ContractVisualState) => s === "cancelled" || s === "returned";

function kindOf(r: ScheduleRowInput, state: ContractVisualState): DotKind {
  if (settled(r)) {
    if (r.paidKop === 0 && r.waivedKop > 0) return "forgiven";
    return (r.lateDays ?? 0) > 0 ? "paidLate" : "paid";
  }
  if (closedState(state)) return "cancelled";
  if (r.status === "overdue") return "overdue";
  if (r.status === "due") return "today";
  return r.paidKop > 0 ? "partial" : "upcoming";
}

/** Лента платежей: по точке на строку графика, по порядку. */
export function paymentDots(
  rows: readonly ScheduleRowInput[],
  state: ContractVisualState,
): PaymentDot[] {
  const V = t.visual;
  return [...rows]
    .sort((a, b) => a.seq - b.seq)
    .map((r) => {
      const kind = kindOf(r, state);
      return {
        seq: r.seq,
        kind,
        tone: DOT_TONE[kind],
        moved: r.moved,
        dueDate: r.dueDate,
        amountKop: r.amountKop,
        label: V.dotLabel(
          formatDate(r.dueDate),
          formatRub(BigInt(r.amountKop)),
          V.dot[kind],
          r.moved,
        ),
      };
    });
}

/** Подпись ленты для диктора: «Платежей 6: оплачено 4, просрочено 1, впереди 1». */
export function dotsSummary(dots: readonly PaymentDot[]): string {
  const V = t.visual;
  const parts = DOT_KINDS.map((k) => [k, dots.filter((d) => d.kind === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => V.ribbonPart[k](n));
  return V.ribbonLabel(dots.length, parts);
}

export interface PaymentProgress {
  /** Строк закрыто (оплачено или списано целиком). */
  settledCount: number;
  count: number;
  /** Оплачено деньгами (без прощённого, Р-14). */
  paidKop: number;
  /** Сколько вообще платить по графику: сумма − списано. */
  dueKop: number;
  /** Доля полосы 0…1 — деньгами. */
  fraction: number;
  /** «Оплачено 1 из 3 платежей», «Оплачено полностью», «Договор отменён…». */
  countText: string;
  /** «10 000 ₽ из 22 000 ₽». */
  moneyText: string;
}

/** Полоса «оплачено 4 из 6 платежей · 32 000 из 48 000 ₽». */
export function paymentProgress(
  rows: readonly ScheduleRowInput[],
  state: ContractVisualState,
): PaymentProgress {
  const V = t.visual;
  const paidKop = rows.reduce((s, r) => s + r.paidKop, 0);
  const waived = rows.reduce((s, r) => s + r.waivedKop, 0);
  const total = rows.reduce((s, r) => s + r.amountKop, 0);
  const settledCount = rows.filter(settled).length;
  // Отменён или возврат — платить больше нечего: «нужно» = уже оплачено (Р-15).
  const dueKop = closedState(state) ? paidKop : total - waived;
  const fraction = dueKop <= 0 ? 1 : Math.min(1, paidKop / dueKop);
  const countText =
    state === "cancelled"
      ? V.progressCancelled
      : state === "returned"
        ? V.progressReturned
        : settledCount === rows.length && rows.length > 0
          ? V.progressClosed
          : V.progressCount(settledCount, rows.length);
  return {
    settledCount,
    count: rows.length,
    paidKop,
    dueKop,
    fraction,
    countText,
    moneyText: V.progressMoney(formatRub(BigInt(paidKop)), formatRub(BigInt(dueKop))),
  };
}

/** Платёж в истории клиента (карточка клиента): как его отдаёт API. */
export interface HistoryItemInput {
  dueDate: string;
  lateDays: number;
  settled: boolean;
}

export type HistoryKind = "onTime" | "late" | "overdue";
export const HISTORY_TONE = { onTime: "good", late: "warning", overdue: "danger" } as const;

/** Точки истории платежей рядом с буквой: вовремя / с опозданием / просрочен. */
export function historyDots(items: readonly HistoryItemInput[]) {
  const dots = items.map((i) => {
    const kind: HistoryKind = !i.settled ? "overdue" : i.lateDays > 0 ? "late" : "onTime";
    return { dueDate: i.dueDate, kind, tone: HISTORY_TONE[kind] };
  });
  const n = (k: HistoryKind) => dots.filter((d) => d.kind === k).length;
  return {
    dots,
    label:
      dots.length === 0
        ? t.visual.history.empty
        : t.visual.history.label(n("onTime"), n("late"), n("overdue")),
  };
}

/**
 * Принятый первый взнос (D-103): сумма подтверждённых платежей `down_payment`
 * и день самого раннего; не принят — null. Одна функция на приложения
 * покупателя и магазина: своя часть полосы и первая строка графика.
 */
export function downPaid(
  payments: readonly { status: string; kind: string; paidOn: string; amountKop: number }[],
): { paidOn: string; amountKop: number } | null {
  const down = payments.filter((p) => p.status === "confirmed" && p.kind === "down_payment");
  const first = down[0];
  if (!first) return null;
  return {
    paidOn: down.reduce((min, p) => (p.paidOn < min ? p.paidOn : min), first.paidOn),
    amountKop: down.reduce((sum, p) => sum + p.amountKop, 0),
  };
}

/**
 * Платёж в месяц (голос владельца 12.11.2026: «отдельно ежемесячный платёж»):
 * сумма, которая чаще всего стоит в графике — последняя строка бывает меньше
 * из-за округления. При равенстве — та, что раньше в графике (обычно первая
 * строка — обычный платёж, округление — в последней). Графика нет — null.
 */
export function monthlyKop(schedule: readonly { amountKop: number }[]): number | null {
  const counts = new Map<number, number>();
  for (const r of schedule) counts.set(r.amountKop, (counts.get(r.amountKop) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const [amount, count] of counts) {
    if (count > bestCount) {
      best = amount;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Вид части ленты месяцев: взнос, оплачен (оплачено и списано магазином),
 * частично, просрочен, следующий к оплате, впереди.
 */
export type RibbonKind = "down" | "paid" | "partial" | "overdue" | "next" | "future";

export interface RibbonPart {
  kind: RibbonKind;
  /** Закрытая доля части 0–1 (у взноса и оплаченной — 1). */
  fraction: number;
  /** Подпись под частью: «взнос», «дек.»; null — без подписи (частей много). */
  label: string | null;
  /** День срока (у взноса — день оплаты). */
  date: string;
}

/** Больше частей не читается в ширине телефона — тогда сплошная полоса. */
export const RIBBON_MAX = 24;
/** До стольких частей подписан каждый месяц; больше — взнос, следующий и последний. */
export const RIBBON_LABELS_MAX = 8;

/**
 * Следующий к оплате (12.11.2026): первая незакрытая строка, которую база ещё не
 * считает просроченной — в льготные дни строка остаётся «следующей», а не красной.
 * Одно правило на подвал героя, ленту и выделение в графике во всех трёх местах.
 */
export function nextDueRow<
  R extends { amountKop: number; paidKop: number; waivedKop: number; status: string },
>(schedule: readonly R[]): R | null {
  return (
    schedule.find((r) => r.paidKop + r.waivedKop < r.amountKop && r.status !== "overdue") ?? null
  );
}

/**
 * Лента месяцев героя договора (12.11.2026, голос владельца «следующий выделить»):
 * по части на взнос и строку графика. Следующий — `nextDueRow` (как «Следующий
 * платёж» под лентой и выделенная строка графика); просроченная — по статусу базы
 * (после льготных дней). Подписи — коротким месяцем. Покупатель, приложение
 * магазина и кабинет рисуют одно и то же.
 */
export function paymentRibbon(
  schedule: readonly {
    dueDate: string;
    amountKop: number;
    paidKop: number;
    waivedKop: number;
    status: string;
  }[],
  down: { paidOn: string; amountKop: number } | null,
): RibbonPart[] {
  const next = nextDueRow(schedule);
  const rows = schedule.map((r): RibbonPart => {
    const closed = r.paidKop + r.waivedKop;
    // Доля — отношение, не деньги: считаем в целых десятитысячных.
    const fraction =
      r.amountKop <= 0 || closed >= r.amountKop
        ? 1
        : Math.floor((Math.max(closed, 0) * 10_000) / r.amountKop) / 10_000;
    const kind: RibbonKind =
      fraction >= 1
        ? "paid"
        : r.status === "overdue"
          ? "overdue"
          : r === next
            ? "next"
            : fraction > 0
              ? "partial"
              : "future";
    return { kind, fraction, label: formatMonthShort(r.dueDate.slice(0, 7)), date: r.dueDate };
  });
  const parts: RibbonPart[] = [
    ...(down && down.amountKop > 0
      ? [
          {
            kind: "down" as const,
            fraction: 1,
            label: t.contracts.card.ribbonDown,
            date: down.paidOn,
          },
        ]
      : []),
    ...rows,
  ];
  if (parts.length <= RIBBON_LABELS_MAX) return parts;
  return parts.map((p, i) =>
    p.kind === "down" || p.kind === "next" || i === parts.length - 1 ? p : { ...p, label: null },
  );
}
