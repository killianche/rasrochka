// Тона статусов и букв клиента (09 §2.6): буква и подпись на подложке читаются
// (≥ 4,5), знак — точка, край буквы, отрезок полосы — виден на карточке и экране (≥ 3).
import { describe, expect, it } from "vitest";
import { webColors } from "./colors";
import { contrast } from "./contrast";
import { field, fieldColors } from "./field";
import { size } from "./scales";
import { TONES, toneColors } from "./tones";

describe("тона: контраст во всех темах, с «Сейфом» веба (D-144)", () => {
  for (const theme of ["nebo", "tetrad", "seyf", "seyfDay"] as const) {
    const c = webColors[theme];
    for (const tone of TONES) {
      const t = toneColors[tone];
      it(`${theme}: ${tone} — текст на подложке ≥ 4,5`, () => {
        expect(contrast(c[t.ink], c[t.soft])).toBeGreaterThanOrEqual(4.5);
      });
      it(`${theme}: ${tone} — знак на карточке и на экране ≥ 3`, () => {
        expect(contrast(c[t.mark], c.surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(c[t.mark], c.canvas)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});

describe("поле формы (09 §4.1)", () => {
  it("одна высота с токеном поля, шрифт ≥ 16, цель нажатия ≥ 44", () => {
    expect(field.height).toBe(size.input);
    expect(field.height).toBeGreaterThanOrEqual(48);
    expect(field.height).toBeLessThanOrEqual(52);
    expect(field.fontSize).toBeGreaterThanOrEqual(16);
    expect(field.height).toBeGreaterThanOrEqual(size.touch);
  });
  it("край поля читается ≥ 3:1 на заливке поля и на карточке во всех темах", () => {
    for (const theme of ["nebo", "tetrad", "seyf", "seyfDay"] as const) {
      const c = webColors[theme];
      expect(contrast(c[fieldColors.edge], c[fieldColors.fill])).toBeGreaterThanOrEqual(3);
      expect(contrast(c[fieldColors.focus], c[fieldColors.fill])).toBeGreaterThanOrEqual(3);
      expect(contrast(c[fieldColors.error], c[fieldColors.fill])).toBeGreaterThanOrEqual(3);
      expect(contrast(c[fieldColors.ink], c[fieldColors.fill])).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(c[fieldColors.disabledInk], c[fieldColors.disabledFill]),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
