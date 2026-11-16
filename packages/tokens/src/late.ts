// Тёмная просрочка в светлой теме (D-153, владелец 16.11.2026: «Бордо: тёмное вино, белый
// текст, розовые суммы»). В «Сейфе · день» карточки стопки «Просрочено» и панель с тоном
// danger — тёмное бордо, поэтому внутри них свои цвета текста, сумм, линий и плашек.
// Тема без записи здесь рисует просрочку обычными токенами палитры (stackLate + ink).

import type { WebThemeName } from "./colors";

export interface LateInverse {
  /** Градиент подложки: верх-лево → низ-право. Сплошной цвет для контраста — `stackLate`. */
  from: string;
  to: string;
  /** Имя, заголовки, кнопка-ссылка. */
  ink: string;
  /** Товар, подписи к суммам. */
  mute: string;
  /** Суммы и дни просрочки (вместо dangerInk). */
  accent: string;
  /** Обещание оплатить (вместо warningInk). */
  warning: string;
  /** Плашки и вторичные кнопки внутри карточки. */
  tint: string;
  /** Разделители. */
  line: string;
  /** Контур полей и кнопок. */
  outline: string;
  /** «Оплачено» на бордо: полоса платежей и галочка (бутылочный зелёный здесь не читается). */
  good: string;
  /** Тень карточки: бордовое свечение вниз и светлый волосок. */
  shadow: string;
}

export const lateInverse: Readonly<Partial<Record<WebThemeName, LateInverse>>> = {
  seyfDay: {
    from: "#7E1A36",
    to: "#4A0C1F",
    ink: "#FFFFFF",
    mute: "#E9C7CF",
    accent: "#FFB4C2",
    warning: "#F6E3E8",
    tint: "rgba(255,255,255,0.14)",
    line: "rgba(255,255,255,0.18)",
    outline: "rgba(255,255,255,0.3)",
    good: "#9ED6B9",
    shadow: "0px 12px 24px -12px rgba(74,12,31,0.6), 0px 0px 0px 1px rgba(255,255,255,0.08)",
  },
};

/** Темы с тёмной просрочкой. */
export const LATE_INVERSE_THEMES = Object.keys(lateInverse) as WebThemeName[];

/** CSS-блок для темы: переопределяет переменные внутри карточек просрочки. */
export function lateInverseCss(theme: WebThemeName): string | null {
  const l = lateInverse[theme];
  if (!l) return null;
  const bg = `linear-gradient(160deg, ${l.from} 0%, ${l.to} 100%)`;
  const selector = [
    `:root[data-theme="${theme}"] .stack-card[data-tone="late"]`,
    `:root[data-theme="${theme}"] .tone-panel[data-tone="danger"]`,
  ].join(",\n");
  const vars = [
    // Текст без своего класса (крупная сумма) наследует цвет — задаём его здесь.
    `color: ${l.ink};`,
    `--stack-bg: ${bg};`,
    `--panel-bg: ${bg};`,
    "--stack-top: rgba(255,255,255,0.1);",
    "--panel-top: rgba(255,255,255,0.1);",
    "--color-stack-shade: rgba(0,0,0,0);",
    `--shadow-stack: ${l.shadow};`,
    `--shadow-card: ${l.shadow};`,
    `--color-ink: ${l.ink};`,
    `--color-mute: ${l.mute};`,
    `--color-brand: ${l.ink};`,
    `--color-danger: ${l.accent};`,
    `--color-danger-ink: ${l.accent};`,
    `--color-danger-soft: ${l.tint};`,
    `--color-warning: ${l.mute};`,
    `--color-good: ${l.good};`,
    `--color-good-ink: ${l.good};`,
    `--color-warning-ink: ${l.warning};`,
    `--color-hairline: ${l.line};`,
    `--color-line: ${l.line};`,
    `--color-outline: ${l.outline};`,
    `--color-surface: ${l.tint};`,
    `--color-surface-2: ${l.tint};`,
    `--color-brand-soft: ${l.tint};`,
    `--color-brand-soft-ink: ${l.ink};`,
  ];
  return `${selector} {\n${vars.map((v) => `  ${v}`).join("\n")}\n}`;
}
