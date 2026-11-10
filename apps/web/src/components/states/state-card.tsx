// Общая карточка состояний экрана (пусто, ошибка, нет доступа): плоская
// поверхность surface без теней и рамок, знак в круге 56 на canvas или —
// у пустых состояний (цикл 12) — объёмная картинка из общего набора.

import type { IllustrationName } from "@rasrochka/illustrations";
import type { ReactNode } from "react";
import { Illustration } from "@/components/illustration";
import type { LucideIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function StateCard({
  icon: Icon,
  art,
  title,
  titleLevel = 2,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  /** Объёмная картинка вместо знака в круге (пустые состояния). */
  art?: IllustrationName;
  title: string;
  titleLevel?: 1 | 2;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const Heading = titleLevel === 1 ? "h1" : "h2";
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-xl rounded-lg bg-surface px-xl py-xxxl text-center",
        className,
      )}
    >
      {art ? (
        <Illustration name={art} float />
      ) : (
        <span className="grid size-initials place-items-center rounded-full bg-canvas text-mute">
          <Icon className="size-icon" aria-hidden="true" strokeWidth={2} />
        </span>
      )}
      <div className="flex max-w-state-text flex-col gap-xs">
        <Heading className={titleLevel === 1 ? "text-title" : "text-heading"}>{title}</Heading>
        <div className="text-body text-mute">{children}</div>
      </div>
      {action}
    </section>
  );
}
