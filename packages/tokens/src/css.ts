// CSS-переменные для веба (09 §10, D-104): «Небо» в :root, «Тетрадь» — по атрибуту
// data-theme="tetrad" на <html>. Обе темы светлые; системная тёмная схема не меняет вид.
// Тёмная «Сейф» (D-144) — отдельным блоком buildWebThemesCss(): она только у
// веб-кабинета, общий tokens.css (сайт, письма) её не несёт.

import { type ColorToken, WEB_THEMES, type WebThemeName, webColors } from "./colors";
import { depth, edge } from "./depth";
import { field, fieldColors } from "./field";
import { lateInverseCss } from "./late";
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
export function toCssVariables(theme: WebThemeName): string {
  const palette = webColors[theme];
  // «Сейф» — тёмная: полосы прокрутки, поля даты и автозаполнение браузер рисует тёмными.
  const lines = [`color-scheme: ${theme === "seyf" ? "dark" : "light"};`];
  for (const token of Object.keys(palette) as ColorToken[]) {
    lines.push(`--color-${kebab(token)}: ${palette[token]};`);
  }
  lines.push(`--material-depth: ${material.depth[theme]};`);
  lines.push(`--sheet-depth: ${material.sheetDepth[theme]};`);
  lines.push(`--shadow-card: ${depth.card[theme]};`);
  lines.push(`--shadow-raised: ${depth.raised[theme]};`);
  lines.push(`--shadow-stack: ${depth.stack[theme]};`);
  // Пустая тень — «0 0 #0000», а не none: none в составном box-shadow Tailwind сбрасывает всё объявление.
  lines.push(`--shadow-button: ${depth.button[theme] || "0 0 #0000"};`);
  lines.push(`--edge-width: ${edge[theme]}px;`);
  lines.push(`--material-edge-width: ${material.edgeWidth[theme]}px;`);
  // Материал героя — ссылки на палитру темы.
  lines.push(
    `--material-bg: radial-gradient(110% 80% at 100% 0%, ${palette.materialGlow} 0%, transparent ${material.glowStop * 100}%), linear-gradient(${material.angle}deg, ${palette.materialFrom} 0%, ${palette.materialTo} 100%);`,
  );
  for (const name of [
    "ink",
    "inkSecondary",
    "glow",
    "track",
    "fill",
    "down",
    "line",
    "chip",
    "edge",
  ]) {
    lines.push(`--material-${kebab(name)}: var(--color-material-${kebab(name)});`);
  }
  // Синяя плитка главного раздела в «Все разделы»: градиент бренда (белый значок 5,6:1).
  lines.push(
    `--glyph-hero-bg: linear-gradient(150deg, ${palette.brand} 0%, ${palette.brandPressed} 100%);`,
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
  const nebo = toCssVariables("nebo").split("\n");
  const tetrad = toCssVariables("tetrad").split("\n");
  return [
    "/* Сгенерировано из @rasrochka/tokens (pnpm --filter @rasrochka/tokens build:css). Не править руками. */",
    block(":root", [...sharedVariables(), ...nebo]),
    block(':root[data-theme="tetrad"]', tetrad),
    "",
  ].join("\n\n");
}

/** Темы только веб-кабинета (D-144): «Сейф» по атрибуту data-theme="seyf" на <html>. */
export function buildWebThemesCss(): string {
  return [
    block(':root[data-theme="seyf"]', toCssVariables("seyf").split("\n")),
    // «Сейф · день» (D-147): светлая пара «Сейфа».
    block(':root[data-theme="seyfDay"]', toCssVariables("seyfDay").split("\n")),
    // D-153: тёмная бордовая просрочка внутри светлой темы.
    ...WEB_THEMES.map(lateInverseCss).filter((css): css is string => css !== null),
    "",
  ].join("\n\n");
}
