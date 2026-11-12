// Знак первого взноса (D-103, голос владельца 12.11.2026 «у первого взноса
// должен быть отдельный дизайн… везде»): сиреневый кошелёк перед словом. Цвет —
// packages/tokens (`down`, `downInk`), меняется там; тот же знак у веба —
// components/ui/down-label.tsx.

import { size } from "@rasrochka/tokens";
import { Icon } from "./Icon";
import { Wallet } from "./icons";

export function DownMark() {
  return <Icon icon={Wallet} tone="down" size={size.iconSmall} />;
}
