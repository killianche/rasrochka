// Рассрочка из списка API — в общей карточке InstallmentCard (ui-native):
// одна на «Мои рассрочки» и «Закрытые». Что в ней показать — buyerContractRow
// (@rasrochka/views): суммы и счётчики из API, срок — dueState (packages/rules). Фото главного товара — из
// API (photoUrl, 11.11.2026); нет фото — объёмная картинка вида товара.
import { t } from "@rasrochka/texts";
import { InstallmentCard, StatusText } from "@rasrochka/ui-native";
import { buyerContractRow } from "@rasrochka/views";
import type { MyContractRow } from "@/api/queries";
import { photoSource } from "@/photo";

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
  // Какие сведения в карточке (полоса, просрочка, следующий, пилюля) — buyerContractRow.
  const v = buyerContractRow(c, today);
  return (
    <InstallmentCard
      title={v.title}
      store={v.store}
      photo={photoSource(c.photoUrl)}
      {...(v.status
        ? {
            pill: <StatusText kind="contract" status={c.status} label={v.status.label} />,
            pillLabel: v.status.label,
          }
        : {})}
      {...(v.progress ? { progress: v.progress } : {})}
      {...(v.overdue ? { overdue: v.overdue } : {})}
      {...(v.next ? { next: v.next } : {})}
      index={index}
      onPress={onPress}
      accessibilityHint={t.buyer.home.openContract}
    />
  );
}
