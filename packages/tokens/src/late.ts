// Тёмная просрочка в светлой теме (D-153; D-155, владелец 16.11.2026: бледно-розовые суммы и
// кнопки на бордо «выглядят как ошибка» — внутри только белое и нейтральное). В «Сейфе · день» карточки стопки «Просрочено» и панель с тоном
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
  /** Наведение и нажатие на вторичную кнопку: чуть светлее бордо, белый текст читается. */
  hover: string;
  /** Разделители. */
  line: string;
  /** Контур полей и кнопок. */
  outline: string;
  /** «Оплачено» на бордо: полоса платежей и галочка (бутылочный зелёный здесь не читается). */
  good: string;
  /** Главная кнопка («Принять») и ярлык дней: светлая заливка… */
  action: string;
  /** …нажатое состояние… */
  actionPressed: string;
  /** …и бордовый текст на ней. */
  onAction: string;
  /** Плитки внутри карточки — тёмные «колодцы», а не светлые плашки. */
  well: string;
  /** Тень карточки: бордовое свечение вниз и светлый волосок. */
  shadow: string;
}

export const lateInverse: Readonly<Partial<Record<WebThemeName, LateInverse>>> = {
  // D-155 «Вино и серебро»: внутри бордо только белое и нейтральное, без розового.
  seyfDay: {
    from: "#6E1631",
    to: "#3F0A1B",
    ink: "#FFFFFF",
    mute: "#DAD7D8",
    accent: "#FFFFFF",
    warning: "#E2C47E",
    tint: "rgba(0,0,0,0.2)",
    hover: "rgba(255,255,255,0.14)",
    line: "rgba(255,255,255,0.16)",
    outline: "rgba(255,255,255,0.42)",
    good: "#A9D9C0",
    action: "#FFFFFF",
    actionPressed: "#ECE9EA",
    onAction: "#5A1028",
    well: "rgba(0,0,0,0.22)",
    shadow: "0px 14px 28px -14px rgba(63,10,27,0.55), 0px 0px 0px 1px rgba(0,0,0,0.12)",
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
    "--stack-top: rgba(255,255,255,0.08);",
    "--panel-top: rgba(255,255,255,0.08);",
    "--color-stack-shade: rgba(0,0,0,0);",
    `--shadow-stack: ${l.shadow};`,
    `--shadow-card: ${l.shadow};`,
    `--shadow-raised: inset 0 0 0 1.5px ${l.outline};`,
    `--color-ink: ${l.ink};`,
    `--color-mute: ${l.mute};`,
    `--color-brand: ${l.ink};`,
    `--color-danger: ${l.accent};`,
    `--color-danger-ink: ${l.accent};`,
    `--color-danger-soft: ${l.action};`,
    `--color-warning: ${l.warning};`,
    `--color-good: ${l.good};`,
    `--color-good-ink: ${l.good};`,
    `--color-warning-ink: ${l.warning};`,
    `--color-hairline: ${l.line};`,
    `--color-line: ${l.line};`,
    `--color-outline: ${l.outline};`,
    `--color-action: ${l.action};`,
    `--color-action-pressed: ${l.actionPressed};`,
    `--color-on-brand: ${l.onAction};`,
    "--color-surface: transparent;",
    `--color-surface-2: ${l.tint};`,
    // Наведение и нажатие (кнопки soft, ghost, outline, строки): светлый фон темы дал бы
    // белый текст на светло-сером (владелец, 16.11.2026: «Напомнить» при наведении).
    `--color-surface-pressed: ${l.hover};`,
    "--color-brand-soft: transparent;",
    `--color-brand-soft-ink: ${l.ink};`,
  ];
  const inside = (cls: string) =>
    [
      `:root[data-theme="${theme}"] .stack-card[data-tone="late"] ${cls}`,
      `:root[data-theme="${theme}"] .tone-panel[data-tone="danger"] ${cls}`,
    ].join(",\n");
  const extra = [
    // Ярлык дней: светлая плашка с бордовым текстом.
    `${inside(".bg-danger-soft")} {\n  color: ${l.onAction};\n}`,
    // Круглые кнопки — контур без заливки.
    `${inside(".press-round")} {\n  box-shadow: inset 0 0 0 1.5px ${l.outline};\n}`,
    // Плитки — тёмные колодцы.
    `${inside(".tone-tile")} {\n  background: ${l.well};\n  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.06);\n}`,
  ];
  return [`${selector} {\n${vars.map((v) => `  ${v}`).join("\n")}\n}`, ...extra].join("\n");
}
