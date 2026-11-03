// Пусто: что здесь появится — без выдуманных данных (08 §5).
import type { LucideIcon } from "lucide-react";
import { StateCard } from "./state-card";

export function EmptyState({
  icon,
  title,
  text,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <StateCard icon={icon} title={title}>
      <p>{text}</p>
    </StateCard>
  );
}
