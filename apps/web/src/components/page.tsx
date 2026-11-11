// Заголовок раздела и его содержимое; появление — один раз (09 §6).
// Редизайн 10.11.2026 (§2.2): заголовок 28/600 — экран начинается с денег, а не
// с заголовка; двухцветный «**Сегодня** 10 ноября» (вторая часть — mute) вместо
// отдельной строки с датой. Справа — одно действие («+ Новая») или «⋯».
import type { ReactNode } from "react";

export function Page({
  title,
  titleMute,
  subtitle,
  action,
  children,
}: {
  title: string;
  /** Вторая часть заголовка тише: дата, номер. */
  titleMute?: string;
  subtitle?: string;
  /** Кнопка справа от заголовка: «+ Новая», «Настроить». */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-lg">
      <header className="rise flex flex-col gap-xxs">
        <div className="flex flex-wrap items-center justify-between gap-md">
          {/* Длинное слово в узком окне (зум 200 %) переносится, а не раздвигает экран. */}
          <h1 className="min-w-0 text-title wrap-break-word">
            {title}
            {titleMute ? (
              <>
                {" "}
                <span className="text-mute [font-weight:var(--font-weight-label)]">
                  {titleMute}
                </span>
              </>
            ) : null}
          </h1>
          {action}
        </div>
        {subtitle ? <p className="text-body text-mute first-letter:uppercase">{subtitle}</p> : null}
      </header>
      <div className="rise [--rise-step:1]">{children}</div>
    </div>
  );
}
