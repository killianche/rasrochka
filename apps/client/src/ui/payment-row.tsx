// Строки платежей покупателя — одна общая строка PaymentLine (ui-native) на
// «Платежи» (ближайшие и история) и договор (график и принятые платежи).
// Здесь — только перевод ответа API в её подписи.
//
// Принятый магазином платёж (D-097): статус словами покупателя («Принято»,
// «Отменён» — не «Сторно») и почему отменён; как и чем внесён — «Наличные ·
// в магазине». Строка графика: срок словом — «Сегодня», «Через 2 дня»,
// «Просрочка · 3 дня» (dueState из packages/rules).
import { formatRub, nextDueRow } from "@rasrochka/core";
import { capitalize, t } from "@rasrochka/texts";
import { Card, dueStatus, PaymentLine, type PaymentStatus } from "@rasrochka/ui-native";
import { View } from "react-native";
import type { MyContract, MyPayment, MyPayments } from "@/api/queries";
import { rowDue, scheduleLines } from "./schedule";

const F = t.buyer.feed;

const LOOK: Record<MyPayment["status"], PaymentStatus> = {
  confirmed: "paid",
  reversed: "refunded",
};

type Row = Pick<
  MyPayment,
  "amountKop" | "paidOn" | "method" | "source" | "status" | "kind" | "reversalCode"
>;

export function paymentNote(p: Row): string | null {
  if (p.status === "reversed" && p.reversalCode) {
    return t.buyer.reversedBecause(t.payments.reverse.reasons[p.reversalCode]);
  }
  return null;
}

/** Чем внесён: «Первый взнос», «Наличные». */
function methodOf(p: Row): string {
  return p.kind === "down_payment"
    ? t.buyer.downPayment
    : (t.payments.method[p.method as keyof typeof t.payments.method] ?? "");
}

/**
 * Принятый платёж. `where` — товар («Платежи», по всем рассрочкам): тогда он
 * названием, а способ — второй строкой; в договоре названием — способ.
 */
export function PaymentRow({
  p,
  separator,
  where,
  store,
}: {
  p: Row;
  separator?: boolean;
  where?: string;
  /** Магазин — первой строкой под товаром («Платежи»). */
  store?: string;
}) {
  const method = methodOf(p);
  const source = F.source[p.source];
  const note = paymentNote(p);
  // Принятый взнос — своим видом (D-103): сиреневая плитка и кошелёк.
  const down = p.kind === "down_payment" && p.status === "confirmed";
  const subtitle = [store, where ? F.how(method, source) : capitalize(source), note]
    .filter(Boolean)
    .join("\n");
  return (
    <PaymentLine
      date={p.paidOn}
      amountKop={BigInt(p.amountKop)}
      title={where ?? method}
      subtitle={subtitle}
      status={{ status: down ? "down" : LOOK[p.status], label: t.buyer.paymentStatus[p.status] }}
      {...(separator ? { separator } : {})}
    />
  );
}

/**
 * График договора строками платежа (договор, подтверждение, «График платежей»).
 * `down` — принятый первый взнос: первой строкой, своим видом (D-103) — «Внесён».
 */
export function ScheduleRows({
  c,
  today,
  down,
}: {
  c: Pick<MyContract, "schedule">;
  today: string;
  down?: { paidOn: string; amountKop: number } | null;
}) {
  const lines = scheduleLines(c, today);
  // Следующий к оплате — как на ленте и в подвале героя (`nextDueRow`).
  const nextSeq = nextDueRow(c.schedule)?.seq;
  const nextKey = nextSeq === undefined ? undefined : String(nextSeq);
  return (
    <Card variant="list">
      <View role="list" aria-label={t.native.schedule.title}>
        {down ? (
          <PaymentLine
            date={down.paidOn}
            amountKop={BigInt(down.amountKop)}
            title={t.buyer.downPayment}
            status={{ status: "down", label: t.buyer.downPaid }}
          />
        ) : null}
        {lines.map((l, i) => (
          <PaymentLine
            key={l.key}
            date={l.date}
            amountKop={l.amountKop}
            title={l.title}
            {...(l.subtitle ? { subtitle: l.subtitle } : {})}
            status={dueStatus(l.due)}
            muted={
              l.due !== "paid" &&
              l.key !== nextKey &&
              (l.due.kind === "later" || l.due.kind === "soon")
            }
            {...(l.key === nextKey ? { next: t.contracts.card.awaitingPay } : {})}
            {...((i > 0 ? lines[i - 1]?.key !== nextKey : Boolean(down))
              ? { separator: true }
              : {})}
          />
        ))}
      </View>
    </Card>
  );
}

type DueRow = MyPayments["due"][number];

/** Строка «Ближайших»: товар и магазин, сумма к оплате, срок словом. */
export function DueRow({
  r,
  title,
  today,
  separator,
  onPress,
}: {
  r: DueRow;
  /** Товар договора; нет названия — магазин и номер. */
  title: string | null;
  today: string;
  separator?: boolean;
  onPress: () => void;
}) {
  return (
    <PaymentLine
      date={r.dueDate}
      amountKop={BigInt(r.amountKop)}
      title={title ?? F.where(r.store, r.number)}
      {...(title ? { subtitle: r.store } : {})}
      status={dueStatus(rowDue(r, today))}
      {...(separator ? { separator } : {})}
      onPress={onPress}
    />
  );
}

/** Итог месяца: «К оплате 14 200 ₽» — строки графика, «Внесено …» — принятые платежи. */
export const monthDueTotal = (kop: bigint) => F.monthDue(formatRub(kop));
export const monthPaidTotal = (kop: bigint) => F.monthPaid(formatRub(kop));
