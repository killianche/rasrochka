// Тёмная просрочка (D-153): текст и суммы читаются на обоих концах градиента.
import { describe, expect, it } from "vitest";
import { webColors } from "./colors";
import { composite, contrast } from "./contrast";
import { LATE_INVERSE_THEMES, lateInverse, lateInverseCss } from "./late";

describe("тёмная просрочка", () => {
  it("есть в «Сейфе · день» и только в нём", () => {
    expect(LATE_INVERSE_THEMES).toEqual(["seyfDay"]);
    expect(lateInverseCss("nebo")).toBeNull();
  });

  for (const theme of LATE_INVERSE_THEMES) {
    const l = lateInverse[theme];
    if (!l) continue;
    for (const bg of [l.from, l.to, webColors[theme].stackLate]) {
      for (const [name, fg] of [
        ["ink", l.ink],
        ["mute", l.mute],
        ["accent", l.accent],
        ["warning", l.warning],
        ["good", l.good],
      ] as const) {
        it(`${theme}: ${name} ${fg} на ${bg} ≥ 4,5`, () => {
          expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
    it(`${theme}: текст ${l.onAction} на кнопке ${l.action} ≥ 4,5`, () => {
      expect(contrast(l.onAction, l.action)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(l.onAction, l.actionPressed)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${theme}: CSS перекрашивает карточку просрочки и панель danger`, () => {
      const css = lateInverseCss(theme) ?? "";
      expect(css).toContain(`.stack-card[data-tone="late"]`);
      expect(css).toContain(`.tone-panel[data-tone="danger"]`);
      expect(css).toContain(`--color-ink: ${l.ink};`);
      expect(css).toContain(`color: ${l.ink};`);
      expect(css).toContain(`--color-action: ${l.action};`);
      expect(css).toContain(`.tone-tile`);
    });
    // Владелец, 16.11.2026: «Напомнить» (вариант soft) при наведении становился светло-серым
    // с белым текстом. Все фоны наведения и нажатия внутри бордо — тёмные, белый текст читается.
    it(`${theme}: белый текст читается на кнопке при наведении и нажатии`, () => {
      const css = lateInverseCss(theme) ?? "";
      expect(css).toContain(`--color-surface-pressed: ${l.hover};`);
      expect(contrast(l.ink, composite(l.hover, l.from))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(l.ink, composite(l.tint, l.from))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
