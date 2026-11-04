// StatusPill — статус платежа и договора (09 §2.4). Никогда не только цвет:
// всегда иконка + текст.

import { t } from "@rasrochka/texts";
import { type ColorToken, radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { speakable } from "../rasrochka/speech";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import {
  BadgeCheck,
  Circle,
  CircleCheck,
  CircleDashed,
  Clock,
  Hourglass,
  type LucideIcon,
  TriangleAlert,
  Undo2,
} from "./icons";

export const PAYMENT_STATUSES = [
  "paid",
  "next",
  "future",
  "overdue",
  "partial",
  "pending",
  "closed",
  "refunded",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface StatusAppearance {
  label: string;
  glyph: LucideIcon;
  /** Имя иконки Lucide — для сверки с таблицей 09 §2.4. */
  iconName: string;
  /** Цвет иконки. */
  icon: ColorToken;
  /** Цвет текста. */
  ink: ColorToken;
  background: ColorToken;
}

const APPEARANCE: Record<PaymentStatus, StatusAppearance> = {
  paid: {
    label: t.native.status.paid,
    glyph: CircleCheck,
    iconName: "circle-check",
    icon: "mute",
    ink: "mute",
    background: "surface",
  },
  next: {
    label: t.native.status.next,
    glyph: Clock,
    iconName: "clock",
    icon: "badgeInk",
    ink: "badgeInk",
    background: "badge",
  },
  future: {
    label: t.native.status.future,
    glyph: Circle,
    iconName: "circle",
    icon: "mute",
    ink: "ink",
    background: "surface",
  },
  overdue: {
    label: t.native.status.overdue,
    glyph: TriangleAlert,
    iconName: "triangle-alert",
    icon: "danger",
    ink: "dangerInk",
    background: "dangerSoft",
  },
  partial: {
    label: t.native.status.partial,
    glyph: CircleDashed,
    iconName: "circle-dashed",
    icon: "warningInk",
    ink: "warningInk",
    background: "warningSoft",
  },
  pending: {
    label: t.native.status.pending,
    glyph: Hourglass,
    iconName: "hourglass",
    icon: "warningInk",
    ink: "warningInk",
    background: "warningSoft",
  },
  closed: {
    label: t.native.status.closed,
    glyph: BadgeCheck,
    iconName: "badge-check",
    icon: "badgeInk",
    ink: "badgeInk",
    background: "badge",
  },
  refunded: {
    label: t.native.status.refund,
    glyph: Undo2,
    iconName: "undo-2",
    icon: "mute",
    ink: "mute",
    background: "surface",
  },
};

export function statusAppearance(status: PaymentStatus): StatusAppearance {
  return APPEARANCE[status];
}

export interface StatusPillProps {
  status: PaymentStatus;
  /** Подпись точнее статуса: «Просрочка 3 дня», «Оплачено 3 000 из 7 100». */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function StatusPill({ status, label, style }: StatusPillProps) {
  const look = APPEARANCE[status];
  return <Pill look={look} label={label ?? look.label} testID={`status-${status}`} style={style} />;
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
  testID,
  style,
}: {
  look: PillLook;
  label: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      // Для читалки пилюля — один элемент; суммы в подписи словами.
      accessible
      aria-label={speakable(label)}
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
