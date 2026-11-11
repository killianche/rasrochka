// Строка платежа у покупателя: сумма, способ и дата, статус словами
// покупателя («Принято», «Отменён» — не «Сторно») и почему, если отменён.
// Только принятые магазином платежи (D-097). Слева — плитка со значком способа
// (редизайн 10.11.2026), справа — статус значком и словом, без пилюли.
import { t } from "@rasrochka/texts";
import { size } from "@rasrochka/tokens";
import {
  IconTile,
  icons,
  ListRow,
  type LucideIcon,
  type PaymentStatus,
  StatusText,
} from "@rasrochka/ui-native";
import type { MyPayment } from "@/api/queries";
import { day, rub, rubSpoken } from "@/format";

const LOOK: Record<MyPayment["status"], PaymentStatus> = {
  confirmed: "paid",
  reversed: "refunded",
};

const METHOD_ICON: Record<string, LucideIcon> = {
  cash: icons.Banknote,
  card_transfer: icons.ArrowLeftRight,
  bank_transfer: icons.Landmark,
  terminal: icons.CreditCard,
};

type Row = Pick<MyPayment, "amountKop" | "paidOn" | "method" | "status" | "kind" | "reversalCode">;

export function paymentNote(p: Row): string | null {
  if (p.status === "reversed" && p.reversalCode) {
    return t.buyer.reversedBecause(t.payments.reverse.reasons[p.reversalCode]);
  }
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
      titleVariant="bodyStrong"
      subtitle={meta}
      leading={
        <IconTile
          icon={p.status === "reversed" ? icons.Undo2 : (METHOD_ICON[p.method] ?? icons.Wallet)}
        />
      }
      leadingWidth={size.avatar}
      trailing={<StatusText status={LOOK[p.status]} label={status} />}
      accessibilityLabel={`${rubSpoken(p.amountKop)}, ${status}. ${meta}`}
      {...(separator ? { separator } : {})}
    />
  );
}
