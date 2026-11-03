// ContractRow (09 §7.2): фото товара · название + остаток · магазин +
// следующий платёж или «Просрочка» (знак danger, текст danger-ink).

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { size, space } from "@rasrochka/tokens";
import type { ImageSource } from "expo-image";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { TriangleAlert } from "../components/icons";
import { ListRow } from "../components/ListRow";
import { ProductPhoto } from "../components/ProductPhoto";
import { Money } from "./Money";

export interface ContractRowProps {
  title: string;
  store: string;
  photo?: ImageSource | number | null;
  /** Сколько осталось заплатить, копейки. */
  remainingKop: bigint;
  /** Следующий платёж: короткая дата («5 дек») и сумма. */
  next?: { date: string; amountKop: bigint };
  overdue?: boolean;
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
  separator,
  onPress,
}: ContractRowProps) {
  const status = overdue
    ? "просрочка"
    : next
      ? `следующий платёж ${next.date}, ${rubAccessibilityLabel(next.amountKop)}`
      : null;

  return (
    <ListRow
      title={title}
      subtitle={store}
      leading={<ProductPhoto source={photo} />}
      trailing={<Money kop={remainingKop} variant="strong" />}
      trailingSub={
        overdue ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
            <Icon icon={TriangleAlert} tone="danger" size={size.iconSmall} />
            <AppText variant="smallStrong" tone="dangerInk">
              Просрочка
            </AppText>
          </View>
        ) : next ? (
          <AppText variant="small" tone="mute" numeric>
            {`${next.date}, ${formatRub(next.amountKop)}`}
          </AppText>
        ) : undefined
      }
      separator={separator}
      onPress={onPress}
      accessibilityLabel={[title, `осталось ${rubAccessibilityLabel(remainingKop)}`, store, status]
        .filter(Boolean)
        .join(", ")}
    />
  );
}
