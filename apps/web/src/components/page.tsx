// Заголовок раздела и его содержимое; появление — один раз (09 §6).
// Редизайн 10.11.2026 (§2.2): заголовок 28/600 — экран начинается с денег, а не
// с заголовка; двухцветный «**Сегодня** 10 ноября» (вторая часть — mute) вместо
// отдельной строки с датой. Справа — одно действие («+ Новая») или «⋯».
// Вкладки в заголовке (11.11.2026): «Рассрочки  Клиенты» — два раздела под одним
// пунктом меню; выбранная — цветом текста и полоской под словом.
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export interface PageTab {
  to: string;
  label: string;
}

export function Page({
  title,
  titleMute,
  subtitle,
  action,
  tabs,
  children,
}: {
  title: string;
  /** Соседние разделы вкладками вместо заголовка; title остаётся заголовком для диктора. */
  tabs?: readonly PageTab[];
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
          {tabs ? (
            <>
              <h1 className="sr-only">{title}</h1>
              <PageTabs tabs={tabs} label={title} />
            </>
          ) : (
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
          )}
          {action}
        </div>
        {subtitle ? <p className="text-body text-mute first-letter:uppercase">{subtitle}</p> : null}
      </header>
      <div className="rise [--rise-step:1]">{children}</div>
    </div>
  );
}

function PageTabs({ tabs, label }: { tabs: readonly PageTab[]; label: string }) {
  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap items-baseline gap-x-xl gap-y-xs">
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          className="group relative rounded-md pb-xs text-title text-mute outline-none transition-colors duration-(--duration-press) ease-premium hover:text-ink focus-visible:ring-2 focus-visible:ring-brand aria-[current=page]:text-ink"
        >
          {tab.label}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-xxs origin-left scale-x-0 rounded-full bg-brand transition-transform duration-(--duration-press) ease-premium group-aria-[current=page]:scale-x-100"
          />
        </Link>
      ))}
    </nav>
  );
}
