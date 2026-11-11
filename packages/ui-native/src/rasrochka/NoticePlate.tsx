// NoticePlate — плашка «что от вас ждут» (E1.6г, D-081): договор ждёт
// подтверждения, «вы сообщили: это не я». Знак + цвет + текст (09 §1 п. 9),
// главное действие — кнопкой внутри. Для просрочки — OverduePlate (там своя
// крупная строка «Сумма долга не изменится»).

import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { IconTile } from "../components/IconTile";
import { CircleAlert, FilePen, type LucideIcon } from "../components/icons";

export interface NoticePlateProps {
  /** «Ждёт вашего подтверждения». */
  title: string;
  /** Что сделать и почему. */
  text?: string;
  /** brand — просьба (подтвердить), danger — что-то не так («это не я»). */
  tone?: "brand" | "danger";
  icon?: LucideIcon;
  /** Кнопки: «Посмотреть и подтвердить». */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function NoticePlate({
  title,
  text,
  tone = "brand",
  icon,
  children,
  style,
}: NoticePlateProps) {
  return (
    <Card style={style}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.md }}>
        <IconTile
          icon={icon ?? (tone === "danger" ? CircleAlert : FilePen)}
          tone={tone === "danger" ? "danger" : "good"}
        />
        <View style={{ flex: 1, gap: space.xxs, alignSelf: "center" }}>
          <AppText
            variant="bodyStrong"
            tone={tone === "danger" ? "dangerInk" : "ink"}
            role="heading"
          >
            {title}
          </AppText>
          {text ? (
            <AppText variant="small" tone="mute">
              {text}
            </AppText>
          ) : null}
        </View>
      </View>
      {children ? <View style={{ marginTop: space.lg, gap: space.sm }}>{children}</View> : null}
    </Card>
  );
}
