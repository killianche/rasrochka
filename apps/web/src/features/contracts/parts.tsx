// Части экранов договора: статус, итог (цена, взнос, наценка, итог, платёж),
// график и открытие PDF. Общие для мастера, списка и карточки договора.
import { formatRub, formatShareBp } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";
import { formatDateNear, t } from "@rasrochka/texts";
import type { ContractStatus } from "@/api/adapter";
import { contractDocumentUrl } from "@/api/adapter";
import { DownLabel } from "@/components/ui/down-label";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";

/** Статус договора — общая пилюля (цикл 12, STATUS_LOOK.contract). */
export function StatusBadge({ status }: { status: ContractStatus }) {
  return <StatusPill kind="contract" status={status} />;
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

function Row({
  label,
  value,
  strong = false,
  down = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** Строка первого взноса — своим видом (D-103). */
  down?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt className={strong ? "text-body-strong" : "text-body text-mute"}>
        {down ? <DownLabel>{label}</DownLabel> : label}
      </dt>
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
        <Row label={s.down} value={formatRub(totals.downKop)} down />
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

/** «29 ноября» в текущем году, «27 января 2027 г.» — в другом (formatDateNear). */
const scheduleDate = (day: string) => formatDateNear(day, businessToday().slice(0, 4));

export function ScheduleTable({
  rows,
  statuses,
}: {
  rows: { seq: number; dueDate: string; amountKop: bigint; paidKop?: bigint }[];
  /** Статус строки: пилюля и пояснение (договор) или слово. */
  statuses?: Record<number, React.ReactNode>;
}) {
  const s = t.contracts.summary;
  return (
    <table className="w-full text-small tabular">
      <caption className="sr-only">{s.schedule}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.seq} className="border-b border-hairline last:border-b-0">
            {/* Номер — на телефоне только для диктора: три колонки с пилюлей не помещаются
                на крупном тексте (цикл 12, текст 200 %). */}
            <th
              scope="row"
              className="py-xs pr-md text-left align-top font-normal text-mute max-sm:sr-only"
            >
              {r.seq}
            </th>
            {/* Дата: «29 ноября», год — только если не текущий; перенос — только перед
                годом: «27 января / 2027 г.» (цикл 11, А-11). Статус — пилюлей под датой. */}
            <td className="py-xs pr-md align-top">
              {scheduleDate(r.dueDate)}
              {statuses?.[r.seq] ? (
                <span className="mt-xxs flex flex-col items-start gap-xxs text-caption text-mute">
                  {statuses[r.seq]}
                </span>
              ) : null}
            </td>
            <td className="py-xs text-right align-top">{formatRub(r.amountKop)}</td>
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
