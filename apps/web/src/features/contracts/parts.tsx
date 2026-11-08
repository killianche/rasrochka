// Части экранов договора: статус, итог (цена, взнос, наценка, итог, платёж),
// график и открытие PDF. Общие для мастера, списка и карточки договора.
import { formatRub, formatShareBp } from "@rasrochka/core";
import { formatDate, t } from "@rasrochka/texts";
import type { ContractStatus } from "@/api/adapter";
import { contractDocumentUrl } from "@/api/adapter";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<ContractStatus, string> = {
  draft: "bg-surface text-mute",
  awaiting_signature: "bg-warning-soft text-warning-ink",
  active: "bg-brand-soft text-brand-soft-ink",
  completed: "bg-surface text-ink",
  cancelled: "bg-surface text-mute",
  returned: "bg-surface text-mute",
  // Пока только «прощён» (D-083): не тревожный цвет.
  written_off: "bg-surface text-mute",
};

export function StatusBadge({ status }: { status: ContractStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-md py-xxs text-caption-strong",
        STATUS_TONE[status],
      )}
    >
      {t.contracts.status[status]}
    </span>
  );
}

export interface Totals {
  priceKop: bigint;
  downKop: bigint;
  markupKop: bigint;
  totalKop: bigint;
  remainingKop: bigint;
  regularKop: bigint;
  lastKop: bigint;
  termMonths: number;
  /** Только профиль «ДУМ ЧР 2026» (04 §12.5). */
  markupShareBp: number | null;
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt className={strong ? "text-body-strong" : "text-body text-mute"}>{label}</dt>
      <dd className={cn("text-right tabular", strong ? "text-body-strong" : "text-body")}>
        {value}
      </dd>
    </div>
  );
}

/** Итог договора: платёж крупно, затем цена, взнос, наценка в рублях, итог. */
export function TotalsBlock({ totals }: { totals: Totals }) {
  const s = t.contracts.summary;
  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-col gap-xxs">
        <p className="text-small text-mute">{s.monthly}</p>
        <p className="text-heading tabular">
          {s.regular(formatRub(totals.regularKop), totals.termMonths)}
        </p>
        {totals.lastKop !== totals.regularKop ? (
          <p className="text-small text-mute tabular">{s.lastPayment(formatRub(totals.lastKop))}</p>
        ) : null}
      </div>
      <dl className="flex flex-col gap-xs">
        <Row label={s.price} value={formatRub(totals.priceKop)} />
        <Row label={s.down} value={formatRub(totals.downKop)} />
        <Row label={s.markup} value={formatRub(totals.markupKop)} />
        {totals.markupShareBp !== null ? (
          <p className="text-right text-small text-mute tabular">
            {s.markupShare(formatShareBp(totals.markupShareBp))}
          </p>
        ) : null}
        <Row label={s.totalPrice} value={formatRub(totals.totalKop)} strong />
        <Row label={s.remaining} value={formatRub(totals.remainingKop)} />
      </dl>
      <p className="text-small text-mute">{s.fixed}</p>
    </div>
  );
}

export function ScheduleTable({
  rows,
  statuses,
}: {
  rows: { seq: number; dueDate: string; amountKop: bigint; paidKop?: bigint }[];
  statuses?: Record<number, string>;
}) {
  const s = t.contracts.summary;
  return (
    <table className="w-full text-small tabular">
      <caption className="sr-only">{s.schedule}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.seq} className="border-b border-hairline last:border-b-0">
            <th scope="row" className="py-xs pr-md text-left font-normal text-mute">
              {r.seq}
            </th>
            {/* Дата не разрывается: «27 ноября 2026 г.» одной строкой (цикл 11, А-11). */}
            <td className="whitespace-nowrap py-xs pr-md">{formatDate(r.dueDate)}</td>
            <td className="py-xs text-right">
              {formatRub(r.amountKop)}
              {statuses?.[r.seq] ? (
                <span className="block text-caption text-mute">{statuses[r.seq]}</span>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Открыть документ договора в новой вкладке. Вкладка открывается сразу (по
 * нажатию — иначе её закроет блокировщик всплывающих окон), адрес — ссылка на
 * 5 минут от сервера. print — сразу печать (браузер покажет PDF и диалог).
 */
export async function openDocument(contractId: string, docId: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const url = await contractDocumentUrl(contractId, docId);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else window.location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}
