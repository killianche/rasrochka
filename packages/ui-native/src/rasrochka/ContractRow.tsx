// ContractRow (редизайн 10.11.2026, §2.5, §4): картинка вида товара на плитке ·
// название + остаток · магазин + один знак статуса без пилюли: «⚠ Просрочка»,
// «⌛ Ждёт подтверждения», следующий платёж — датой и суммой. Высота строки —
// одна (72), с крупным шрифтом правая часть уходит под название.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { size } from "@rasrochka/tokens";
import type { ImageSource } from "expo-image";
import type { ReactNode } from "react";
import { AppText } from "../components/AppText";
import { ListRow } from "../components/ListRow";
import { ProductArt } from "../components/ProductArt";
import { ProductPhoto } from "../components/ProductPhoto";
import { StatusText } from "../components/StatusPill";
import { Money } from "./Money";

export interface ContractRowProps {
  title: string;
  store: string;
  /** Фото товара; без него — объёмная картинка вида товара по названию. */
  photo?: ImageSource | number | null;
  /** Сколько осталось заплатить, копейки. */
  remainingKop: bigint;
  /** Следующий платёж: короткая дата («5 дек») и сумма. */
  next?: { date: string; amountKop: bigint };
  overdue?: boolean;
  /** Статус не «действует» — знаком справа: StatusText «Ждёт подтверждения», «Погашен». */
  pill?: ReactNode;
  /** Подпись статуса для диктора, если есть pill. */
  pillLabel?: string;
  separator?: boolean;
  onPress?: () => void;
}

export function ContractRow({
  title,
  store,
  photo,
  remainingKop,
  next,
  overdue = false,
  pill,
  pillLabel,
  separator,
  onPress,
}: ContractRowProps) {
  const status = overdue
    ? t.native.contract.overdue
    : pill
      ? (pillLabel ?? null)
      : next
        ? t.native.contract.nextPayment(next.date, rubAccessibilityLabel(next.amountKop))
        : null;

  return (
    <ListRow
      title={title}
      titleVariant="bodyStrong"
      subtitle={store}
      leading={photo ? <ProductPhoto source={photo} title={title} /> : <ProductArt title={title} />}
      leadingWidth={size.photo}
      trailing={<Money kop={remainingKop} variant="strong" />}
      trailingSub={
        overdue ? (
          <StatusText status="overdue" />
        ) : pill ? (
          pill
        ) : next ? (
          <AppText variant="small" tone="mute" numeric>
            {`${next.date}, ${formatRub(next.amountKop)}`}
          </AppText>
        ) : undefined
      }
      separator={separator}
      onPress={onPress}
      accessibilityLabel={[
        title,
        t.native.contract.remaining(rubAccessibilityLabel(remainingKop)),
        store,
        status,
      ]
        .filter(Boolean)
        .join(", ")}
    />
  );
}
