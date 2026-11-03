// Badge — бейдж badge-ink на badge (09 §2.2): «через 3 дня», «Сегодня»,
// «Закрыта». Та же пилюля, что у StatusPill, иконка необязательна.

import type { StyleProp, ViewStyle } from "react-native";
import type { LucideIcon } from "./icons";
import { Pill } from "./StatusPill";

export interface BadgeProps {
  label: string;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, icon, style }: BadgeProps) {
  return (
    <Pill
      look={{ glyph: icon, icon: "badgeInk", ink: "badgeInk", background: "badge" }}
      label={label}
      style={style}
    />
  );
}
