// Строка платежа у покупателя: сумма, способ и дата, статус словами
// покупателя («На проверке у магазина», «Принято», «Магазин не нашёл платёж»,
// «Отменён» — не «Сторно») и почему, если отменён или не найден.
import { t } from "@rasrochka/texts";
import { ListRow, type PaymentStatus, StatusPill } from "@rasrochka/ui-native";
import type { MyPayment } from "@/api/queries";
import { day, rub, rubSpoken } from "@/format";

const LOOK: Record<MyPayment["status"], PaymentStatus> = {
  confirmed: "paid",
  pending: "pending",
  rejected: "closed",
  reversed: "refunded",
};

type Row = Pick<
  MyPayment,
  "amountKop" | "paidOn" | "method" | "status" | "kind" | "reversalCode" | "rejectReason"
>;

export function paymentNote(p: Row): string | null {
  if (p.status === "reversed" && p.reversalCode) {
    return t.buyer.reversedBecause(t.payments.reverse.reasons[p.reversalCode]);
  }
  if (p.status === "rejected" && p.rejectReason) return t.buyer.rejectedBecause(p.rejectReason);
  return null;
}

export function PaymentRow({
  p,
  separator,
  where,
}: {
  p: Row;
  separator?: boolean;
  where?: string;
}) {
  const status = t.buyer.paymentStatus[p.status];
  const method =
    p.kind === "down_payment"
      ? t.buyer.downPayment
      : (t.payments.method[p.method as keyof typeof t.payments.method] ?? "");
  const note = paymentNote(p);
  const meta = [where, t.buyer.paymentMeta(method, day(p.paidOn)), note].filter(Boolean).join("\n");
  return (
    <ListRow
      title={rub(p.amountKop)}
      subtitle={meta}
      trailing={<StatusPill status={LOOK[p.status]} label={status} />}
      accessibilityLabel={`${rubSpoken(p.amountKop)}, ${status}. ${meta}`}
      {...(separator ? { separator } : {})}
    />
  );
}
