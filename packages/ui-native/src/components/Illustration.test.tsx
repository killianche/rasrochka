// Рисунок «Рисунок»: вектор, а не картинка-файл; скрыт от диктора; размер — токен;
// контур и заливки берут цвета текущей темы («Небо», «Тетрадь»).
import { inkPalette } from "@rasrochka/illustrations";
import { colors, size } from "@rasrochka/tokens";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { Illustration } from "./Illustration";
import { ErrorState } from "./States";

/** Цвета всех линий и заливок рисунка, как их отдал react-native-svg для веба. */
function paints(root: HTMLElement): Set<string> {
  const out = new Set<string>();
  for (const el of root.querySelectorAll("path, rect, circle")) {
    for (const attr of ["fill", "stroke"]) {
      const v = el.getAttribute(attr);
      if (v) out.add(v.toUpperCase());
    }
  }
  return out;
}

describe("Illustration", () => {
  it("svg вместо файла, скрыт от диктора, сторона — токен", () => {
    const r = renderWithTheme(<Illustration name="wallet" size="hero" />);
    const art = r.getByTestId("art-wallet");
    expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(art.querySelector("svg")).not.toBeNull();
    expect(art.querySelector("img")).toBeNull();
    expect(getComputedStyle(art).width).toBe(`${size.artHero}px`);
  });

  it("цвета — из темы: контур «Тетради» графитовый, заливки — смесь бренда", () => {
    for (const mode of ["nebo", "tetrad"] as const) {
      const r = renderWithTheme(<Illustration name="gift" />, { initialMode: mode });
      const used = paints(r.getByTestId("art-gift"));
      const palette = inkPalette(colors[mode]);
      for (const color of [palette.line, palette.body, palette.soft, palette.accent])
        expect([mode, color, used.has(color.toUpperCase())]).toEqual([mode, color, true]);
      r.unmount();
    }
  });

  it("«Нет связи»: ошибка загрузки показывает облако", () => {
    const r = renderWithTheme(<ErrorState onRetry={() => undefined} />);
    expect(r.getByTestId("art-offline")).toBeTruthy();
  });
});
