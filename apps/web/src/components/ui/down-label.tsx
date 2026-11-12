// Подпись первого взноса (D-103, голос владельца 12.11.2026 «у первого взноса
// должен быть отдельный дизайн… везде»): сиреневый кошелёк и слово цветом
// `down-ink` — в калькуляторе, итогах договора и везде, где взнос строкой.
// Цвет — packages/tokens (`down`), меняется там.
import { Wallet } from "./icons";

export function DownLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-xxs text-down-ink">
      <Wallet aria-hidden="true" className="size-icon-sm shrink-0 text-down" />
      {children}
    </span>
  );
}
