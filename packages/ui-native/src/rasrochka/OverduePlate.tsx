// OverduePlate — плашка просрочки (08 §4.5, разбор цикла 5, угол 2): факт
// (знак + цвет + текст, 09 §1 п. 9), крупно «Сумма долга не изменится» и что
// делать — кнопки от экрана. Без угроз: ни «требование», ни «последствия».

import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { IconTile } from "../components/IconTile";
import { TriangleAlert } from "../components/icons";

export interface OverduePlateProps {
  /** «Просрочка 7 100 ₽ · 3 дня». */
  title: string;
  /** «Сумма долга не изменится» — крупно. */
  calm: string;
  /** «Оплатите, как сможете, или позвоните в магазин.» */
  text: string;
  /** Кнопки: «Как оплатить», «Позвонить». */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function OverduePlate({ title, calm, text, children, style }: OverduePlateProps) {
  return (
    <Card style={style}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.md }}>
        <IconTile icon={TriangleAlert} tone="danger" />
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="bodyStrong" tone="dangerInk" role="heading" numeric>
            {title}
          </AppText>
          <AppText variant="bodyStrong">{calm}</AppText>
          <AppText variant="small" tone="mute">
            {text}
          </AppText>
        </View>
      </View>
      {children ? <View style={{ marginTop: space.lg, gap: space.sm }}>{children}</View> : null}
    </Card>
  );
}
