// Рассрочка из списка API — в общей карточке InstallmentCard (ui-native):
// одна на «Мои рассрочки» и «Закрытые». Суммы и счётчики — из API (выводимые
// поля договора), срок — dueState (packages/rules). Фото главного товара — из
// API (photoUrl, 11.11.2026); нет фото — объёмная картинка вида товара.
import { CLIENT, dueState } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { InstallmentCard, StatusText } from "@rasrochka/ui-native";
import type { MyContractRow } from "@/api/queries";
import { day } from "@/format";
import { photoSource } from "@/photo";

const CLOSED: readonly string[] = CLIENT.closedStatuses;

/** «Ждёт подтверждения» — только пока ждут этого человека; подтвердил — оформляет магазин. */
export function statusLabel(c: MyContractRow): string {
  return c.status === "awaiting_signature" && !c.awaitsMe
    ? t.buyer.contract.awaitingStore
    : t.contracts.status[c.status];
}

export function Installment({
  c,
  today,
  index,
  onPress,
}: {
  c: MyContractRow;
  today: string;
  index: number;
  onPress: () => void;
}) {
  const active = c.status === "active";
  const label = statusLabel(c);
  // У отменённого и ждущего подтверждения платить по графику ещё (или уже) нечего — без полосы.
  const withProgress = active || (CLOSED.includes(c.status) && c.status !== "cancelled");
  return (
    <InstallmentCard
      title={c.title ?? c.number}
      store={c.store.name}
      photo={photoSource(c.photoUrl)}
      {...(active
        ? {}
        : {
            pill: <StatusText kind="contract" status={c.status} label={label} />,
            pillLabel: label,
          })}
      {...(withProgress
        ? {
            progress: {
              // Полоса — принятый взнос (своей частью, D-103) и закрытая часть графика
              // (оплачено и списано магазином), как в герое договора.
              paidKop: BigInt(c.paidKop) + BigInt(c.waivedKop),
              downKop: BigInt(c.downPaidKop),
              totalKop: BigInt(c.downPaidKop) + BigInt(c.installmentsTotalKop),
              paidCount: c.installmentsPaid,
              totalCount: c.installmentsCount,
              remainingKop: BigInt(c.remainingKop),
            },
          }
        : {})}
      {...(active && c.overdueKop > 0
        ? {
            overdue: {
              amountKop: BigInt(c.overdueKop),
              due: { kind: "overdue" as const, days: c.overdueDays },
            },
          }
        : {})}
      {...(active && c.nextDueDate && c.nextDueKop !== null
        ? {
            next: {
              amountKop: BigInt(c.nextDueKop),
              date: day(c.nextDueDate),
              due: dueState(c.nextDueDate, today),
            },
          }
        : {})}
      index={index}
      onPress={onPress}
      accessibilityHint={t.buyer.home.openContract}
    />
  );
}
