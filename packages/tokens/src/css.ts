// CSS-переменные для веба (09 §10): светлая тема в :root, тёмная — по системе
// и по атрибуту data-theme; [data-theme="light"] принудительно светлая.

import { type ColorToken, colors, type ThemeName } from "./colors";
import { material } from "./material";
import { motion, radius, space, typography, webFontStack } from "./scales";

/** `surfacePressed` → `surface-pressed`. */
function kebab(camel: string): string {
  return camel.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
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
  for (const name of ["rise", "step", "count", "fill", "sheet", "scrim", "press"] as const) {
    lines.push(`--duration-${name}: ${motion[name]}ms;`);
  }
  lines.push(
    `--rise-offset: ${motion.riseOffset}px;`,
    `--press-scale: ${motion.pressScale};`,
    `--material-bg: linear-gradient(${material.gradient.angle}deg, ${material.gradient.from} 0%, ${material.gradient.to} 100%);`,
    `--material-ink: ${material.ink};`,
    `--material-ink-secondary: ${material.inkSecondary};`,
  );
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
