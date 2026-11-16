import { describe, expect, it } from "vitest";
import { colors, webColors } from "./colors";
import {
  composite,
  contrast,
  contrastPairs,
  GLOW_PEAK,
  glowPeak,
  parseColor,
  resolvePair,
} from "./contrast";

describe("contrast по WCAG 2.x", () => {
  it("белый на чёрном — 21, одинаковые цвета — 1", () => {
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#191C1F", "#191C1F")).toBeCloseTo(1, 5);
  });

  it("сходится с ключевыми парами из 09 §2.2", () => {
    expect(contrast("#FFFFFF", "#007A5C")).toBeCloseTo(5.33, 2);
    expect(contrast("#000000", "#00A87E")).toBeCloseTo(6.9, 2);
    expect(contrast("#007A5C", "#F7F7F7")).toBeCloseTo(4.98, 2);
    expect(contrast("#505A63", "#F7F7F7")).toBeCloseTo(6.57, 2);
    expect(contrast("#B8B8B8", "#16181A")).toBeCloseTo(8.97, 2);
    expect(contrast("#8B0000", "#F7F7F7")).toBeCloseTo(9.34, 2);
    expect(contrast("#FF7B86", "#16181A")).toBeCloseTo(7.15, 2);
  });

  it("полупрозрачный цвет сначала накладывается на подложку", () => {
    // белый 84 % на материале: 6,00 по комментарию-соответствию макета
    expect(contrast("rgba(255,255,255,0.84)", "#0B5E48")).toBeCloseTo(6.0, 1);
    // полностью прозрачный текст не виден: контраст 1
    expect(contrast("rgba(255,255,255,0)", "#0B5E48")).toBeCloseTo(1, 5);
  });

  it("composite: полупрозрачный цвет поверх подложки даёт непрозрачный hex", () => {
    expect(composite("rgba(255,255,255,0.12)", "#0B5E48")).toBe("#28715E");
    expect(composite("#007A5C", "#FFFFFF")).toBe("#007A5C");
  });

  it("самая светлая точка материала: голубой блик «Неба» на начале градиента, в «Тетради» блика нет", () => {
    expect(glowPeak("nebo")).toBe(composite(colors.nebo.materialGlow, colors.nebo.materialFrom));
    expect(contrast(colors.nebo.materialInkSecondary, glowPeak("nebo"))).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(glowPeak("tetrad")).toBe(colors.tetrad.materialFrom);
    // «Сейф» (D-144): латунный блик на тёмной плашке — вторичный текст под ним ≥ 4,5.
    expect(contrast(webColors.seyf.materialInkSecondary, glowPeak("seyf"))).toBeGreaterThanOrEqual(
      4.5,
    );
    // «Сейф · день» (D-151): синий градиент героя с голубым бликом.
    expect(
      contrast(webColors.seyfDay.materialInkSecondary, glowPeak("seyfDay")),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("подложка обязана быть непрозрачной", () => {
    expect(() => contrast("#FFFFFF", "rgba(0,0,0,0.4)")).toThrow(/непрозрачн/);
  });

  it("разбирает #RGB, #RRGGBB и rgba() с пробелами", () => {
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("#007A5C")).toEqual({ r: 0, g: 122, b: 92, a: 1 });
    expect(parseColor("rgba(25, 28, 31, 0.06)")).toEqual({ r: 25, g: 28, b: 31, a: 0.06 });
    expect(() => parseColor("emerald")).toThrow();
  });
});

describe("contrastPairs: все пары проходят в «Небе», «Тетради», «Сейфе» и «Сейфе · день»", () => {
  for (const theme of ["nebo", "tetrad", "seyf", "seyfDay"] as const) {
    for (const pair of contrastPairs.filter(
      (p) => (!p.only || p.only === theme) && !p.except?.includes(theme),
    )) {
      const { fg, bg } = resolvePair(pair, theme);
      it(`${theme}: ${pair.fg} на ${pair.bg} ≥ ${pair.min} (${pair.use})`, () => {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(pair.min);
      });
    }
  }
});

describe("contrastPairs: состав списка", () => {
  const has = (fg: string, bg: string, min: number) =>
    contrastPairs.some((p) => p.fg === fg && p.bg === bg && p.min === min);

  it("текст ≥ 4,5", () => {
    for (const bg of ["canvas", "surface", "sheet"]) {
      expect(has("ink", bg, 4.5)).toBe(true);
      expect(has("mute", bg, 4.5)).toBe(true);
    }
    expect(has("onBrand", "brand", 4.5)).toBe(true);
    expect(has("brand", "canvas", 4.5)).toBe(true);
    expect(has("brand", "surface", 4.5)).toBe(true);
    expect(has("brandSoftInk", "brandSoft", 4.5)).toBe(true);
    expect(has("badgeInk", "badge", 4.5)).toBe(true);
    for (const bg of ["canvas", "surface", "dangerSoft"])
      expect(has("dangerInk", bg, 4.5)).toBe(true);
    for (const bg of ["warningSoft", "canvas", "surface"])
      expect(has("warningInk", bg, 4.5)).toBe(true);
    expect(has("goodInk", "goodSoft", 4.5)).toBe(true);
    expect(has("materialInk", "materialFrom", 4.5)).toBe(true);
  });

  it("текст там, где он реально встречается: нажатая строка, бейдж, выбранный сегмент, блик", () => {
    expect(has("ink", "surfacePressed", 4.5)).toBe(true);
    expect(has("mute", "surfacePressed", 4.5)).toBe(true);
    expect(has("mute", "badge", 4.5)).toBe(true);
    expect(has("brand", "brandSoft", 4.5)).toBe(true);
    expect(has("materialInk", GLOW_PEAK, 4.5)).toBe(true);
    expect(has("materialInkSecondary", GLOW_PEAK, 4.5)).toBe(true);
  });

  it("не-текст ≥ 3: край поля, знак просрочки, полоса оплаты", () => {
    expect(has("fieldEdge", "canvas", 3)).toBe(true);
    for (const bg of ["canvas", "surface", "dangerSoft"]) expect(has("danger", bg, 3)).toBe(true);
    expect(has("brand", "canvas", 3)).toBe(true);
  });

  it("картинки циклов 10–12 — знак графика на карточке ≥ 3 (цикл 12, угол Б)", () => {
    for (const fg of ["brand", "warningInk", "danger", "dangerInk", "ink", "mute"])
      expect(has(fg, "surface", 3)).toBe(true);
    expect(has("brand", "surfacePressed", 3)).toBe(true);
    // Бледная заливка невыбранного столбика (brandSoft на surface ≈ 1:1) больше не используется.
    expect(contrastPairs.some((p) => p.fg === "brandSoft" && p.bg === "surface")).toBe(false);
  });

  it("ссылается только на существующие токены или литералы цвета", () => {
    for (const pair of contrastPairs) {
      for (const ref of [pair.fg, pair.bg]) {
        const isToken = ref in colors.nebo || ref === GLOW_PEAK;
        const isLiteral = /^(#|rgba?\()/.test(ref);
        expect({ ref, ok: isToken || isLiteral }).toEqual({ ref, ok: true });
      }
    }
  });
});
