// Заголовок раздела («Строгий», 14.11.2026): подпись `label` капителью цветом mute,
// как в банковской ведомости, и счётчик бейджем (Count) вместо « · 5» текстом; у «живого» раздела («Ждём
// сегодня») — пульсирующая точка. 28 сверху, 12 снизу — ближе к своему списку
// (отступы задаёт экран). Читалка слышит заголовок, затем число.

import { radius, size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { PulseDot } from "../motion/PulseDot";
import { useTheme } from "../theme/ThemeProvider";

export interface CountProps {
  value: number;
  tone?: "neutral" | "danger";
}

/** Счётчик раздела: круг surface2 (для просрочки — danger-soft). */
export function Count({ value, tone = "neutral" }: CountProps) {
  const { colors } = useTheme();
  const danger = tone === "danger";
  return (
    <View
      testID="count"
      style={{
        minWidth: size.iconMedium + space.xs,
        height: size.iconMedium + space.xs,
        paddingHorizontal: space.xs,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: danger ? colors.dangerSoft : colors.surface2,
      }}
    >
      <AppText
        variant="smallStrong"
        tone={danger ? "dangerInk" : "mute"}
        numeric
        allowFontScaling={false}
      >
        {String(value)}
      </AppText>
    </View>
  );
}

export interface SectionTitleProps {
  title: string;
  count?: number;
  countTone?: CountProps["tone"];
  /** Пульсирующая точка «живого» раздела. */
  live?: boolean;
  /** Пояснение порядка — только для диктора. */
  accessibilityHint?: string;
  /** Справа: тихая ссылка «Все». */
  end?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionTitle({
  title,
  count,
  countTone,
  live = false,
  accessibilityHint,
  end,
  style,
}: SectionTitleProps) {
  return (
    <View
      style={[
        {
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: space.sm,
          paddingHorizontal: space.xxs,
        },
        style,
      ]}
    >
      {live ? <PulseDot /> : null}
      <AppText
        variant="label"
        tone="mute"
        role="heading"
        accessibilityHint={accessibilityHint}
        style={{ flexShrink: 1 }}
      >
        {title}
      </AppText>
      {count === undefined ? null : (
        <Count value={count} {...(countTone ? { tone: countTone } : {})} />
      )}
      {end ? <View style={{ marginLeft: "auto" }}>{end}</View> : null}
    </View>
  );
}
