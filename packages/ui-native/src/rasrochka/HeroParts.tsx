// Детали героя на материальной карточке (редизайн 10.11.2026, §4): чип статуса
// справа сверху, строка «иконка + факт», тонкий разделитель подвала.
// Чип «danger» — своя подложка danger-soft (текст на блике читается только
// на подложке, §7 «Контраст»); «glass» — стекло colors.materialChip.

import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { CalendarClock, type LucideIcon } from "../components/icons";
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
        borderRadius: radius.chip,
        backgroundColor: danger ? colors.dangerSoft : colors.materialChip,
        flexShrink: 1,
      }}
    >
      {icon ? (
        <Icon
          icon={icon}
          size={size.iconSmall}
          color={danger ? colors.danger : colors.materialInk}
        />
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
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs, flexShrink: 1 }}>
      {icon ? <Icon icon={icon} size={size.iconSmall} color={colors.materialInkSecondary} /> : null}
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
 * осталось»): подпись тише, значение жирно, пометка тише. Нет значения — прочерк.
 * Факты рядом — `HeroFacts`. Тот же вид на вебе — HeroFact в карточке договора.
 * 12.11.2026: значение — сумма («Платёж в месяц 12 600 ₽») или дата
 * («Следующий платёж 12 декабря»), пометка — дата или «к оплате 5 000 ₽».
 */
export function HeroFact({
  label,
  value,
  note,
}: {
  label: string;
  value: string | null;
  note?: string | null;
}) {
  // В столбик (крупный шрифт) основа 40 % стала бы высотой — там по содержимому.
  const large = useLargeTextLayout();
  return (
    <View
      accessible
      aria-label={[label, value ?? "", note ?? ""].filter(Boolean).join(", ")}
      style={{ flexGrow: 1, flexBasis: large ? "auto" : "40%", minWidth: 0, gap: space.xxs / 2 }}
    >
      <AppText variant="small" tone="onMaterialSecondary">
        {label}
      </AppText>
      <AppText variant="bodyStrong" tone="onMaterial" numeric>
        {value ?? "—"}
      </AppText>
      {note ? (
        <AppText variant="small" tone="onMaterialSecondary" numeric>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/** Факты по два в ряд (третий — строкой ниже); при крупном шрифте — друг под другом. */
export function HeroFacts({ children }: { children: ReactNode }) {
  const large = useLargeTextLayout();
  return (
    <View
      style={{
        flexDirection: large ? "column" : "row",
        flexWrap: "wrap",
        columnGap: space.lg,
        rowGap: space.md,
      }}
    >
      {children}
    </View>
  );
}

/**
 * Строка подвала героя под лентой месяцев (12.11.2026): значок, подпись и дата
 * слева («Следующий платёж / 12 декабря»), сумма справа жирно и пометка под ней
 * («в месяц 20 200 ₽»). При крупном шрифте сумма — строкой ниже.
 */
export function HeroDue({
  icon,
  label,
  value,
  amount,
  note,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  amount: string | null;
  note?: string | null;
  testID?: string;
}) {
  const { colors } = useTheme();
  const large = useLargeTextLayout();
  return (
    <View
      accessible
      aria-label={[label, value, amount ?? "", note ?? ""].filter(Boolean).join(", ")}
      testID={testID}
      style={{
        flexDirection: large ? "column" : "row",
        alignItems: large ? "flex-start" : "center",
        gap: large ? space.xxs : space.md,
      }}
    >
      <View
        style={{ flex: large ? 0 : 1, flexDirection: "row", alignItems: "center", gap: space.sm }}
      >
        <Icon icon={icon} size={size.icon} color={colors.materialInk} />
        <View style={{ flexShrink: 1 }}>
          <AppText variant="small" tone="onMaterialSecondary">
            {label}
          </AppText>
          <AppText variant="bodyStrong" tone="onMaterial" numeric>
            {value}
          </AppText>
        </View>
      </View>
      {amount ? (
        <View style={{ alignItems: large ? "flex-start" : "flex-end" }}>
          <AppText variant="heading" tone="onMaterial" numeric>
            {amount}
          </AppText>
          {note ? (
            <AppText variant="small" tone="onMaterialSecondary" numeric>
              {note}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * «Следующий платёж» в подвале героя договора — один у покупателя и магазина
 * (13.11.2026): значок календаря, подпись, когда, сколько и «в месяц …». Что
 * показать — считает @rasrochka/views (`contractHero().next`).
 */
export function HeroNextDue({
  value,
  amount,
  note,
}: {
  value: string;
  amount: string;
  note: string | null;
}) {
  return (
    <HeroDue
      icon={CalendarClock}
      label={t.contracts.card.heroNext}
      value={value}
      amount={amount}
      note={note}
      testID="hero-next"
    />
  );
}

/** Разделитель подвала героя: дорожка colors.materialTrack. */
export function HeroDivider() {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      style={{
        height: size.hairline,
        backgroundColor: colors.materialTrack,
        marginTop: space.lg,
        marginBottom: space.md,
      }}
    />
  );
}
