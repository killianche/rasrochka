// CSS-переменные для веба (09 §10): светлая тема в :root, тёмная — по системе
// и по атрибуту data-theme; [data-theme="light"] принудительно светлая.

import { type ColorToken, colors, type ThemeName } from "./colors";
import { depth } from "./depth";
import { field, fieldColors } from "./field";
import { material } from "./material";
import { heroUnit, motion, radius, space, typography, webFontStack } from "./scales";
import { toneColors } from "./tones";

/** `surfacePressed` → `surface-pressed`, `surface2` → `surface-2`. */
function kebab(camel: string): string {
  return camel.replace(/[A-Z]|\d+/g, (ch) => `-${ch.toLowerCase()}`);
}

function block(selector: string, lines: string[], indent = ""): string {
  const body = lines.map((line) => `${indent}  ${line}`).join("\n");
  return `${indent}${selector} {\n${body}\n${indent}}`;
}

/** Цвета и глубина одной темы: строки `--color-<токен>: <значение>;`. */
export function toCssVariables(theme: ThemeName): string {
  const palette = colors[theme];
  const lines = [`color-scheme: ${theme};`];
  for (const token of Object.keys(palette) as ColorToken[]) {
    lines.push(`--color-${kebab(token)}: ${palette[token]};`);
  }
  lines.push(`--material-depth: ${material.depth[theme]};`);
  lines.push(`--sheet-depth: ${material.sheetDepth[theme]};`);
  lines.push(`--shadow-card: ${depth.card[theme]};`);
  lines.push(`--shadow-raised: ${depth.raised[theme]};`);
  // Синяя плитка главного раздела в «Все разделы»: в светлой — градиент бренда
  // (белый значок 5,6:1), в тёмной бренд светлый — там материал героя (7,75:1).
  lines.push(
    `--glyph-hero-bg: ${
      theme === "light"
        ? `linear-gradient(150deg, ${palette.brand} 0%, ${palette.brandPressed} 100%)`
        : "var(--material-bg)"
    };`,
  );
  return lines.join("\n");
}

/** Пиксели макета → rem от 16 px по умолчанию браузера (48 → 3rem). */
const rem = (px: number): string => (px === 0 ? "0" : `${px / 16}rem`);

/** Шкалы, одинаковые в обеих темах. */
function sharedVariables(): string[] {
  const lines = [`--font-sans: ${webFontStack};`];
  for (const [name, style] of Object.entries(typography)) {
    const key = kebab(name);
    lines.push(
      // Кегль и интерлиньяж — в rem (px / 16): текст растёт вместе с размером
      // шрифта в настройках браузера и системы, а не только с масштабом страницы.
      `--font-size-${key}: ${rem(style.fontSize)};`,
      `--line-height-${key}: ${rem(style.lineHeight)};`,
      `--font-weight-${key}: ${style.fontWeight};`,
      `--letter-spacing-${key}: ${rem(style.letterSpacing)};`,
    );
  }
  for (const [name, value] of Object.entries(space)) lines.push(`--space-${name}: ${value}px;`);
  for (const [name, value] of Object.entries(radius)) lines.push(`--radius-${name}: ${value}px;`);
  lines.push(`--ease: cubic-bezier(${motion.ease.join(", ")});`);
  for (const name of [
    "rise",
    "step",
    "count",
    "fill",
    "sheet",
    "scrim",
    "press",
    "chartFill",
    "dotIn",
    "float",
    "rowStep",
    "ringDraw",
    "pulse",
  ] as const) {
    lines.push(`--duration-${kebab(name)}: ${motion[name]}ms;`);
  }
  lines.push(
    `--rise-offset: ${motion.riseOffset}px;`,
    `--float-offset: ${motion.floatOffset}px;`,
    `--press-scale: ${motion.pressScale};`,
    `--material-bg: linear-gradient(${material.gradient.angle}deg, ${material.gradient.from} 0%, ${material.gradient.to} 100%);`,
    `--material-ink: ${material.ink};`,
    `--material-ink-secondary: ${material.inkSecondary};`,
    `--material-glow: ${material.glow};`,
    `--material-track: ${material.track};`,
    `--material-fill: ${material.fill};`,
    `--material-down: ${material.down};`,
    `--material-line: ${material.line};`,
    `--material-chip: ${material.chip};`,
    `--material-edge: ${material.edge};`,
    `--hero-unit-scale: ${heroUnit.scale}em;`,
    `--hero-unit-opacity: ${heroUnit.opacity};`,
  );
  // Поле формы (09 §4.1): размеры в rem — растут с размером шрифта; цвета —
  // ссылки на палитру, поэтому обе темы работают без отдельного блока.
  lines.push(
    `--field-height: ${rem(field.height)};`,
    `--field-textarea-min-height: ${rem(field.textareaMinHeight)};`,
    `--field-radius: ${field.radius}px;`,
    `--field-edge-width: ${field.edge}px;`,
    `--field-edge-active-width: ${field.edgeActive}px;`,
    `--field-padding-x: ${field.paddingX}px;`,
    `--field-label-gap: ${field.labelGap}px;`,
    `--field-gap: ${field.gap}px;`,
    `--field-font-size: ${rem(field.fontSize)};`,
    `--field-icon: ${rem(field.icon)};`,
  );
  for (const [name, token] of Object.entries(fieldColors)) {
    lines.push(`--field-${kebab(name)}: var(--color-${kebab(token)});`);
  }
  for (const [tone, c] of Object.entries(toneColors)) {
    lines.push(
      `--tone-${tone}-mark: var(--color-${kebab(c.mark)});`,
      `--tone-${tone}-soft: var(--color-${kebab(c.soft)});`,
      `--tone-${tone}-ink: var(--color-${kebab(c.ink)});`,
    );
  }
  return lines;
}

/** Полный файл `dist/tokens.css`. */
export function buildTokensCss(): string {
  const light = toCssVariables("light").split("\n");
  const dark = toCssVariables("dark").split("\n");
  return [
    "/* Сгенерировано из @rasrochka/tokens (pnpm --filter @rasrochka/tokens build:css). Не править руками. */",
    block(":root", [...sharedVariables(), ...light]),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme="light"])', dark, "  ")}\n}`,
    block(':root[data-theme="dark"]', dark),
    block(':root[data-theme="light"]', light),
    "",
  ].join("\n\n");
}
