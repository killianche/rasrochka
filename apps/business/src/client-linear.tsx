import { t } from "@rasrochka/texts";
import { fontFamily, linearColors, space } from "@rasrochka/tokens";
import { AppText, Icon, icons, Money, Screen, ThemePalette, useTheme } from "@rasrochka/ui-native";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useCallback, useState } from "react";
import { Pressable, StyleSheet, useColorScheme, View, type ViewStyle } from "react-native";

export const clientRadius = 15;

export function ClientPage({
  title,
  testID,
  onBack,
  children,
}: {
  title?: string;
  testID: string;
  onBack: () => void;
  children: ReactNode;
}) {
  const dark = useColorScheme() === "dark";
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const colors = dark ? linearColors.dark : linearColors.light;
  return (
    <ThemePalette colors={colors}>
      {focused ? <StatusBar style={dark ? "light" : "dark"} /> : null}
      <Screen testID={testID} contentStyle={styles.page}>
        <View style={styles.heading}>
          <Pressable
            role="button"
            aria-label={t.common.back}
            onPress={onBack}
            style={({ pressed }) => [
              styles.back,
              {
                backgroundColor: pressed ? colors.surfacePressed : colors.surface,
                borderColor: colors.hairline,
              },
            ]}
          >
            <Icon icon={icons.ArrowLeft} size={22} />
          </Pressable>
          {title ? <ClientTitle>{title}</ClientTitle> : null}
        </View>
        {children}
      </Screen>
    </ThemePalette>
  );
}

export function ClientTitle({ children }: { children: string }) {
  const { textScale } = useTheme();
  return (
    <AppText
      role="heading"
      style={[styles.title, { fontSize: 30 * textScale, lineHeight: 34 * textScale }]}
    >
      {children}
    </AppText>
  );
}

export function ClientSection({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.heading}>
      <AppText role="heading" variant="bodyStrong">
        {title}
      </AppText>
      {count === undefined ? null : (
        <AppText variant="bodyStrong" tone="mute" numeric>
          {count}
        </AppText>
      )}
    </View>
  );
}

export function ClientSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.surface,
        { backgroundColor: colors.surface, borderColor: colors.hairline },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function ClientAmount({
  label,
  amount,
  overdue = false,
}: {
  label: string;
  amount: number;
  overdue?: boolean;
}) {
  return (
    <View style={styles.amount}>
      <AppText variant="small" tone={overdue ? "dangerInk" : "mute"} style={styles.amountLabel}>
        {label}
      </AppText>
      <Money kop={BigInt(amount)} variant="strong" tone={overdue ? "dangerInk" : "ink"} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg },
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  back: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  title: { fontFamily: fontFamily["700"], letterSpacing: -1, flexShrink: 1 },
  surface: {
    borderWidth: 1,
    borderRadius: clientRadius,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  amount: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  amountLabel: { flexShrink: 1 },
});
