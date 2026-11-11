// Вкладки внутри экрана (карточка договора, голос владельца 11.11.2026):
// пилюли в строку, лента прокручивается вбок, если не влезла (телефон, крупный
// шрифт). Прилипает под шапкой телефона. Доступность — шаблон WAI-ARIA «Tabs»:
// стрелки и Home/End переключают, в Tab-порядке — только выбранная вкладка.
import type { ReactNode } from "react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { Count } from "./count";
import { PILL_CHIP, PILL_OFF, PILL_ON } from "./pill-filter";

export interface TabOption<K extends string> {
  key: K;
  label: string;
  /** Бейдж рядом с подписью; danger — красный, если не ноль. */
  count?: number;
  danger?: boolean;
}

/** id вкладки и её панели — по ним связаны aria-controls и aria-labelledby. */
export const tabId = (base: string, key: string) => `${base}-tab-${key}`;
export const panelId = (base: string, key: string) => `${base}-panel-${key}`;

export function TabStrip<K extends string>({
  label,
  base,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  base: string;
  options: readonly TabOption<K>[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const select = (key: K, focus: boolean) => {
    onChange(key);
    const tab = document.getElementById(tabId(base, key));
    if (focus) tab?.focus();
    tab?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    // Панель уехала под прилипшую ленту (пролистали длинный график) — новая
    // вкладка начинается сразу под лентой, а не на середине. Прилипший элемент
    // scrollIntoView не двигает, поэтому считаем сами.
    const el = strip.current;
    const panel = document.getElementById(panelId(base, value));
    if (el && panel) {
      const bar = el.getBoundingClientRect();
      const top = panel.getBoundingClientRect().top;
      const gap = Number.parseFloat(getComputedStyle(el.parentElement ?? el).rowGap) || 0;
      if (top < bar.bottom) window.scrollTo({ top: window.scrollY + top - bar.bottom - gap });
    }
  };
  const keys = options.map((o) => o.key);
  const move = (from: K, step: number) =>
    keys[(keys.indexOf(from) + step + keys.length) % keys.length] as K;
  return (
    <div
      ref={strip}
      className={cn(
        "sticky top-(--top-bar) z-10 short:top-0 -mx-lg bg-chrome px-lg py-xs backdrop-blur-xl sm:-mx-xxl sm:px-xxl lg:top-0",
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={label}
        className="-my-xxs flex gap-sm overflow-x-auto py-xxs [scrollbar-width:none]"
      >
        {options.map((o) => {
          const on = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              id={tabId(base, o.key)}
              aria-selected={on}
              aria-controls={on ? panelId(base, o.key) : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => select(o.key, false)}
              onKeyDown={(e) => {
                const next =
                  e.key === "ArrowRight"
                    ? move(o.key, 1)
                    : e.key === "ArrowLeft"
                      ? move(o.key, -1)
                      : e.key === "Home"
                        ? keys[0]
                        : e.key === "End"
                          ? keys.at(-1)
                          : undefined;
                if (next === undefined) return;
                e.preventDefault();
                select(next, true);
              }}
              className={cn(
                PILL_CHIP,
                "shrink-0 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand",
                on ? PILL_ON : PILL_OFF,
              )}
            >
              {o.label}
              {o.count ? <Count value={o.count} tone={o.danger ? "danger" : "neutral"} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Панель вкладки: скрытые не рисуются, у видимой — подпись от вкладки. */
export function TabPanel({
  base,
  value,
  children,
  className,
}: {
  base: string;
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="tabpanel"
      id={panelId(base, value)}
      aria-labelledby={tabId(base, value)}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: панель вкладки (WAI-ARIA Tabs) — в «Графике» и «Истории» нечему брать фокус
      tabIndex={0}
      className={cn(
        "flex flex-col gap-lg outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg",
        className,
      )}
    >
      {children}
    </div>
  );
}
