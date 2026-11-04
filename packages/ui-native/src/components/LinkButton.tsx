// LinkButton — действие-ссылка рядом с главной кнопкой (макет «Премиум»):
// тихая (`quiet`, mute: «Мне трудно платить») или цвета бренда («Заменить»).
// Подчёркнута, цель нажатия ≥ 44 pt; при нажатии — приглушение, без сжатия.

import { size } from "@rasrochka/tokens";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { AppText } from "./AppText";

export interface LinkButtonProps {
  title: string;
  tone?: "quiet" | "brand";
  onPress?: () => void;
  /** Раскрывает раздел («Закрытые»): диктор скажет «свёрнуто / развёрнуто». */
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function LinkButton({ title, tone = "quiet", onPress, expanded, style }: LinkButtonProps) {
  return (
    <Pressable
      role="button"
      aria-label={title}
      {...(expanded === undefined ? {} : { "aria-expanded": expanded })}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: size.touch, justifyContent: "center", opacity: pressed ? 0.6 : 1 },
        style,
      ]}
    >
      <AppText
        variant={tone === "quiet" ? "small" : "bodyStrong"}
        tone={tone === "quiet" ? "mute" : "brand"}
        style={{ textDecorationLine: "underline" }}
      >
        {title}
      </AppText>
    </Pressable>
  );
}
