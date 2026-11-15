// StatusPill — статус платежа, договора, магазина (09 §2.4). Никогда не только
// цвет: всегда иконка + слово. Тон и иконка — одна таблица STATUS_LOOK
// (packages/rules), подпись — t.status (packages/texts); цвета — общие тона
// ленты платежей и букв клиента (packages/tokens toneColors): оплачен = А,
// частично = Б, просрочен = В. Тот же вид у веба — components/ui/status-pill.tsx.
// При смене статуса пилюля появляется заново за motion.dotIn (180 мс); при
// уменьшении движения — сразу.

import {
  SCHEDULE_STATUSES,
  type ScheduleStatus,
  type StatusKind,
  type StatusOf,
  statusLook,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { type ColorToken, motion, radius, size, space, toneColors } from "@rasrochka/tokens";
import { type ReactNode, useEffect, useRef } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { speakable } from "../rasrochka/speech";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { ICON_BY_NAME, type LucideIcon } from "./icons";

/** Статусы платежа в графике — SCHEDULE_STATUSES из packages/rules. */
export const PAYMENT_STATUSES = SCHEDULE_STATUSES;
export type PaymentStatus = ScheduleStatus;

export interface StatusAppearance {
  label: string;
  glyph: LucideIcon;
  /** Имя иконки Lucide — из STATUS_LOOK. */
  iconName: string;
  /** Цвет иконки. */
  icon: ColorToken;
  /** Цвет текста. */
  ink: ColorToken;
  background: ColorToken;
}

const LABELS: { [K in StatusKind]: Record<StatusOf<K>, string> } = {
  contract: t.status.contract,
  installment: t.status.installment,
  payment: t.status.payment,
  org: t.status.org,
  schedule: t.status.schedule,
  guarantor: t.status.guarantor,
  request: t.status.request,
};

/** Вид статуса любого вида: тон и иконка из STATUS_LOOK, подпись из t.status. */
export function lookOf<K extends StatusKind>(kind: K, status: StatusOf<K>): StatusAppearance {
  const look = statusLook(kind, status);
  const tone = toneColors[look.tone];
  return {
    label: (LABELS[kind] as Record<string, string>)[status] as string,
    glyph: ICON_BY_NAME[look.icon as keyof typeof ICON_BY_NAME],
    iconName: look.icon,
    icon: tone.mark,
    ink: tone.ink,
    background: tone.soft,
  };
}

export function statusAppearance(status: PaymentStatus): StatusAppearance {
  return lookOf("schedule", status);
}

export type StatusPillProps = (
  | { kind?: "schedule"; status: PaymentStatus }
  | { [K in Exclude<StatusKind, "schedule">]: { kind: K; status: StatusOf<K> } }[Exclude<
      StatusKind,
      "schedule"
    >]
) & {
  /** Подпись точнее статуса: «Просрочка 3 дня», «Оплачено 3 000 из 7 100». */
  label?: string;
  /** Для читалки, если на экране подпись короткая («40 дн.» → «Просрочка · 40 дней»). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function StatusPill(props: StatusPillProps) {
  const { label, accessibilityLabel, style } = props;
  const kind = props.kind ?? "schedule";
  const look = lookOf(kind, props.status as never);
  return (
    <AppearOnChange token={`${kind}:${props.status}`}>
      <Pill
        look={look}
        label={label ?? look.label}
        spoken={accessibilityLabel}
        testID={`status-${props.status}`}
        style={style}
      />
    </AppearOnChange>
  );
}

/** Пилюля при смене статуса проявляется (180 мс); при уменьшении движения — сразу. */
function AppearOnChange({ token, children }: { token: string; children: ReactNode }) {
  const { reduceMotion } = useTheme();
  const shown = useSharedValue(1);
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: проявление — только при смене статуса
  useEffect(() => {
    // Первый показ — без проявления: экран и так появляется целиком.
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduceMotion) return;
    shown.value = 0;
    shown.value = withTiming(1, { duration: motion.dotIn, easing: EASE });
  }, [token]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }), [shown]);
  return (
    <Animated.View style={[{ alignSelf: "flex-start", maxWidth: "100%" }, style]}>
      {children}
    </Animated.View>
  );
}

export interface PillLook {
  glyph?: LucideIcon;
  icon: ColorToken;
  ink: ColorToken;
  background: ColorToken;
}

/** Общая форма бейджа и статуса: пилюля с иконкой и подписью `caption`. */
export function Pill({
  look,
  label,
  spoken,
  testID,
  style,
}: {
  look: PillLook;
  label: string;
  /** Подпись для читалки, если отличается от экранной. */
  spoken?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      // Для читалки пилюля — один элемент; суммы в подписи словами.
      accessible
      aria-label={speakable(spoken ?? label)}
      testID={testID}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "flex-start",
          // Длинная подпись при крупном шрифте переносится внутри пилюли.
          flexShrink: 1,
          maxWidth: "100%",
          gap: space.xxs,
          paddingVertical: space.xxs,
          paddingHorizontal: look.glyph ? space.sm : space.md,
          borderRadius: radius.full,
          backgroundColor: colors[look.background],
        },
        style,
      ]}
    >
      {look.glyph ? <Icon icon={look.glyph} tone={look.icon} size={size.iconSmall} /> : null}
      <AppText variant="caption" tone={look.ink} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Статус в строке списка без пилюли (редизайн 10.11.2026, §2.8): значок и одно
 * слово цветом тона — «⚠ 40 дн.», «⌛ Ждёт». Пилюли — только на экране
 * сущности; в строке их было по две-три, и они перестали быть сигналом.
 * Тот же вид и та же таблица STATUS_LOOK, что у StatusPill.
 */
export function StatusText(props: StatusPillProps) {
  const { label, accessibilityLabel, style } = props;
  const kind = props.kind ?? "schedule";
  const look = lookOf(kind, props.status as never);
  const text = label ?? look.label;
  return (
    <View
      role="img"
      aria-label={speakable(accessibilityLabel ?? text)}
      testID={`status-${props.status}`}
      style={[{ flexDirection: "row", alignItems: "center", gap: space.xxs, flexShrink: 1 }, style]}
    >
      <Icon icon={look.glyph} tone={look.icon} size={size.iconSmall} />
      <AppText variant="smallStrong" tone={look.ink} numeric style={{ flexShrink: 1 }}>
        {text}
      </AppText>
    </View>
  );
}
