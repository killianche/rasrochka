// Детали героя на материальной карточке (редизайн 10.11.2026, §4): чип статуса
// справа сверху, строка «иконка + факт», тонкий разделитель подвала.
// Чип «danger» — своя подложка danger-soft (текст на блике читается только
// на подложке, §7 «Контраст»); «glass» — стекло material.chip.

import { material, radius, size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import type { LucideIcon } from "../components/icons";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";

export interface HeroChipProps {
  label: string;
  tone?: "danger" | "glass";
  icon?: LucideIcon;
  /** Полная подпись для диктора: «Просрочка · 40 дней». */
  accessibilityLabel?: string;
}

export function HeroChip({ label, tone = "glass", icon, accessibilityLabel }: HeroChipProps) {
  const { colors } = useTheme();
  const danger = tone === "danger";
  return (
    <View
      role="img"
      aria-label={accessibilityLabel ?? label}
      testID={danger ? "hero-chip-danger" : "hero-chip"}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.xs,
        minHeight: size.touch - space.md,
        paddingHorizontal: space.md - space.xxs,
        borderRadius: radius.full,
        backgroundColor: danger ? colors.dangerSoft : material.chip,
        flexShrink: 1,
      }}
    >
      {icon ? (
        <Icon icon={icon} size={size.iconSmall} color={danger ? colors.danger : material.ink} />
      ) : null}
      <AppText
        variant="smallStrong"
        numeric
        tone={danger ? "dangerInk" : "onMaterial"}
        style={{ flexShrink: 1 }}
      >
        {label}
      </AppText>
    </View>
  );
}

/** Строка на герое: значок и один факт («🔒 Сумма не вырастет»). */
export function HeroLine({ icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs, flexShrink: 1 }}>
      {icon ? <Icon icon={icon} size={size.iconSmall} color={material.inkSecondary} /> : null}
      {typeof children === "string" ? (
        <AppText variant="small" tone="onMaterialSecondary" numeric style={{ flexShrink: 1 }}>
          {children}
        </AppText>
      ) : (
        children
      )}
    </View>
  );
}

/**
 * Факт в подвале героя (10.11.2026, голос владельца «когда платил, сколько
 * осталось»): подпись тише, сумма жирно, дата тише. Нет суммы — прочерк.
 * Два факта рядом — `HeroFacts`. Тот же вид на вебе — HeroFact в карточке договора.
 */
export function HeroFact({
  label,
  amount,
  date,
}: {
  label: string;
  amount: string | null;
  date: string | null;
}) {
  return (
    <View
      accessible
      aria-label={[label, amount ?? "", date ?? ""].filter(Boolean).join(", ")}
      style={{ flex: 1, minWidth: 0, gap: space.xxs / 2 }}
    >
      <AppText variant="small" tone="onMaterialSecondary">
        {label}
      </AppText>
      <AppText variant="bodyStrong" tone="onMaterial" numeric>
        {amount ?? "—"}
      </AppText>
      {date ? (
        <AppText variant="small" tone="onMaterialSecondary" numeric>
          {date}
        </AppText>
      ) : null}
    </View>
  );
}

/** Два факта рядом; при крупном шрифте — друг под другом. */
export function HeroFacts({ children }: { children: ReactNode }) {
  const large = useLargeTextLayout();
  return (
    <View
      style={{
        flexDirection: large ? "column" : "row",
        gap: large ? space.md : space.lg,
      }}
    >
      {children}
    </View>
  );
}

/** Разделитель подвала героя: дорожка material.track. */
export function HeroDivider() {
  return (
    <View
      aria-hidden
      style={{
        height: size.hairline,
        backgroundColor: material.track,
        marginTop: space.lg,
        marginBottom: space.md,
      }}
    />
  );
}
