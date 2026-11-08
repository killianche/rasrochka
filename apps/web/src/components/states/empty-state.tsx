// Пусто: что здесь появится — без выдуманных данных (08 §5). С объёмной
// картинкой и одним действием (цикл 12): «Клиентов пока нет» → «Добавить клиента».
import type { IllustrationName } from "@rasrochka/illustrations";
import type { ReactNode } from "react";
import type { LucideIcon } from "@/components/ui/icons";
import { StateCard } from "./state-card";

export function EmptyState({
  icon,
  art,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  art?: IllustrationName;
  title: string;
  text: string;
  /** Одно действие: что сделать, чтобы здесь появилось. */
  action?: ReactNode;
}) {
  return (
    <StateCard icon={icon} art={art} title={title} action={action}>
      <p>{text}</p>
    </StateCard>
  );
}
