// Заголовок раздела (title 32/38) и его содержимое; появление — один раз (09 §6).
import type { ReactNode } from "react";

export function Page({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Тихая кнопка справа от заголовка: «Настроить». */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-xxl">
      <header className="rise flex flex-col gap-xxs">
        <div className="flex flex-wrap items-center justify-between gap-md">
          {/* Длинное слово в узком окне (зум 200 %) переносится, а не раздвигает экран. */}
          <h1 className="min-w-0 text-title wrap-break-word">{title}</h1>
          {action}
        </div>
        {subtitle ? <p className="text-body text-mute first-letter:uppercase">{subtitle}</p> : null}
      </header>
      <div className="rise [--rise-step:1]">{children}</div>
    </div>
  );
}
