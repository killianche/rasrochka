// Вид «Рисунок» (ink) — как в студии (kit.css, `:root[data-ill="ink"]`): у тела, второй
// поверхности и акцента сначала сдвинутая на 3,5 заливка, поверх — контур без заливки.
// «Премиум» (D-143): рисунок цветной — контур и линии глубоким синим бренда
// (`brandSoftInk`), не графитом; искры — бренд. Подложки-круга и тени на земле нет. Здесь —
// только слои и цвета из токенов темы; рисуют их ui-native (react-native-svg) и веб (svg).
import { DRAWINGS, type InkGeometry, type InkRole } from "./drawings";
import type { IllustrationName } from "./index";

/** Размеры рисунка: поле, сдвиг заливки, толщина линии (px на экране, не масштабируется). */
export const INK = {
  viewBox: 120,
  shift: 3.5,
  stroke: 2,
  boldStroke: 3.6,
  /** Доля бренда в заливке тела и второй поверхности (остальное — поверхность). */
  bodyShare: 0.22,
  softShare: 0.08,
} as const;

/** Цвет слоя: контур, заливка тела, светлой поверхности, акцента, искры. */
export type InkPaint = "line" | "body" | "soft" | "accent" | "spark";

export interface InkLayer {
  readonly geometry: InkGeometry;
  readonly transform?: string;
  /** fill — сдвинутая заливка (без контура), stroke — линия без заливки. */
  readonly mode: "fill" | "stroke";
  readonly paint: InkPaint;
  /** Только у заливки: сдвиг на INK.shift вправо-вниз. */
  readonly shifted: boolean;
  readonly bold: boolean;
}

const FILL: Partial<Record<InkRole, InkPaint>> = { body: "body", soft: "soft", accent: "accent" };

/** Слои рисунка по порядку отрисовки (как в студии: заливка фигуры — перед её контуром). */
export function inkLayers(name: IllustrationName): readonly InkLayer[] {
  const layers: InkLayer[] = [];
  for (const shape of DRAWINGS[name]) {
    const base = {
      geometry: shape.geometry,
      ...(shape.transform ? { transform: shape.transform } : {}),
      bold: shape.bold === true,
    };
    const fill = FILL[shape.role];
    if (fill) layers.push({ ...base, mode: "fill", paint: fill, shifted: true });
    layers.push({
      ...base,
      mode: "stroke",
      paint: shape.role === "spark" ? "spark" : "line",
      shifted: false,
    });
  }
  return layers;
}

/** Цвета темы, нужные рисунку (подмножество ColorTokens из @rasrochka/tokens). */
export interface InkThemeColors {
  /** Контур и линии рисунка — глубокий синий бренда (D-143). */
  readonly brandSoftInk: string;
  readonly brand: string;
  readonly surface: string;
}

/** Цвета главной плашки, нужные рисунку на ней (тоже ColorTokens). */
export interface InkMaterialColors {
  readonly materialInk: string;
  readonly materialFill: string;
  readonly materialFrom: string;
}

const hex = (color: string): [number, number, number] => {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m?.[1]) throw new Error(`Рисунок: ожидался цвет #RRGGBB, пришло «${color}»`);
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Смесь двух цветов #RRGGBB (как color-mix in srgb): share — доля первого. */
export function mixColor(a: string, b: string, share: number): string {
  const ca = hex(a);
  const cb = hex(b);
  const out = ca.map((v, i) => Math.round(v * share + (cb[i] ?? 0) * (1 - share)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Цвета слоёв для приложений — из токенов текущей темы. */
export function inkPalette(c: InkThemeColors): Record<InkPaint, string> {
  return paint(c.brandSoftInk, c.brand, c.surface);
}

/**
 * Рисунок на главной плашке (hero-ill студии): линия — цвет текста плашки, заливки —
 * голубой полосы по цвету плашки. «Небо» — белая линия на синем, «Тетрадь» — тёмно-синяя
 * на светло-голубом.
 */
export function inkPaletteOnMaterial(c: InkMaterialColors): Record<InkPaint, string> {
  return paint(c.materialInk, c.materialFill, c.materialFrom);
}

function paint(line: string, brand: string, surface: string): Record<InkPaint, string> {
  return {
    line,
    body: mixColor(brand, surface, INK.bodyShare),
    soft: mixColor(brand, surface, INK.softShare),
    accent: brand,
    spark: brand,
  };
}

/** Те же цвета для веба — CSS-переменные токенов: тема меняется без перерисовки. */
export const INK_CSS: Record<InkPaint, string> = {
  line: "var(--color-brand-soft-ink)",
  body: `color-mix(in srgb, var(--color-brand) ${INK.bodyShare * 100}%, var(--color-surface))`,
  soft: `color-mix(in srgb, var(--color-brand) ${INK.softShare * 100}%, var(--color-surface))`,
  accent: "var(--color-brand)",
  spark: "var(--color-brand)",
};
