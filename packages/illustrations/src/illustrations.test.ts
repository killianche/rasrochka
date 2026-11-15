// Рисунки «Рисунок»: список, фигуры и описание совпадают, фигуры в поле, у каждого рисунка
// есть контур и одна заливка бренда, цвета — из токенов темы.
import { describe, expect, it } from "vitest";
import { DRAWINGS } from "./drawings";
import {
  goodsArt,
  ILLUSTRATION_NAMES,
  ILLUSTRATIONS,
  INK,
  INK_CSS,
  inkLayers,
  inkPalette,
  inkPaletteOnMaterial,
  mixColor,
} from "./index";

/** Крайние точки фигуры (для пути — все числа абсолютных команд и сумма относительных). */
function bounds(name: (typeof ILLUSTRATION_NAMES)[number]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const { geometry: g } of DRAWINGS[name]) {
    if (g.kind === "rect") {
      xs.push(g.x, g.x + g.width);
      ys.push(g.y, g.y + g.height);
    } else if (g.kind === "circle") {
      xs.push(g.cx - g.r, g.cx + g.r);
      ys.push(g.cy - g.r, g.cy + g.r);
    } else {
      // Только начальные точки M: грубая, но честная проверка, что рисунок не уехал.
      for (const m of g.d.matchAll(/M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)) {
        xs.push(Number(m[1]));
        ys.push(Number(m[2]));
      }
    }
  }
  return { xs, ys };
}

describe("рисунки «Рисунок»", () => {
  it("список, фигуры и описание — одни и те же имена", () => {
    const names = [...ILLUSTRATION_NAMES].sort();
    expect(Object.keys(DRAWINGS).sort()).toEqual(names);
    expect(Object.keys(ILLUSTRATIONS).sort()).toEqual(names);
    expect(ILLUSTRATION_NAMES.length).toBeLessThanOrEqual(30);
  });

  it("у каждого записано, где он используется", () => {
    for (const name of ILLUSTRATION_NAMES)
      expect(ILLUSTRATIONS[name].usedIn.length).toBeGreaterThan(0);
  });

  it("фигуры внутри поля 120×120 (с учётом сдвига заливки)", () => {
    const max = INK.viewBox - INK.shift;
    for (const name of ILLUSTRATION_NAMES) {
      const { xs, ys } = bounds(name);
      for (const v of [...xs, ...ys]) expect([name, v >= 0 && v <= max]).toEqual([name, true]);
    }
  });

  it("в каждом рисунке — тело, акцент бренда и контур", () => {
    for (const name of ILLUSTRATION_NAMES) {
      const layers = inkLayers(name);
      const paints = new Set(layers.map((l) => l.paint));
      expect([name, paints.has("accent"), paints.has("line")]).toEqual([name, true, true]);
      // Заливка всегда сдвинута и без контура, линия — без сдвига.
      for (const l of layers) expect(l.shifted).toBe(l.mode === "fill");
    }
  });

  it("заливка фигуры идёт перед её контуром (как в студии)", () => {
    const layers = inkLayers("contract");
    expect(layers.slice(0, 2).map((l) => [l.mode, l.paint])).toEqual([
      ["fill", "soft"],
      ["stroke", "line"],
    ]);
    expect(layers.slice(0, 2).every((l) => l.transform === "rotate(8 67 52)")).toBe(true);
  });

  it("цвета — из токенов: смесь бренда с поверхностью, как color-mix в студии", () => {
    expect(mixColor("#1570A8", "#FFFFFF", 0.22)).toBe("#CCE0EC");
    expect(mixColor("#000000", "#FFFFFF", 0)).toBe("#FFFFFF");
    const palette = inkPalette({ brandSoftInk: "#0F5A88", brand: "#1570A8", surface: "#FFFFFF" });
    // «Премиум» (D-143): контур цветной — глубокий синий бренда, не графит.
    expect(palette).toEqual({
      line: "#0F5A88",
      body: "#CCE0EC",
      soft: "#ECF4F8",
      accent: "#1570A8",
      spark: "#1570A8",
    });
    expect(INK_CSS.body).toBe("color-mix(in srgb, var(--color-brand) 22%, var(--color-surface))");
    expect(INK_CSS.line).toBe("var(--color-brand-soft-ink)");
    // На главной плашке «Неба»: белая линия, заливки — голубой полосы по синему.
    expect(
      inkPaletteOnMaterial({
        materialInk: "#FFFFFF",
        materialFill: "#C6EBFF",
        materialFrom: "#125A8E",
      }),
    ).toMatchObject({ line: "#FFFFFF", accent: "#C6EBFF" });
    expect(() => mixColor("red", "#FFFFFF", 0.5)).toThrow(/#RRGGBB/);
  });

  it("вид товара по названию; не узнали — коробка", () => {
    const cases: [string | null, string][] = [
      ["iPhone 15 Pro 256 ГБ", "phone"],
      ["Samsung Galaxy A55", "phone"],
      ["Телевизор Samsung QLED 55", "tv"],
      ["Apple Watch Series 9", "watch"],
      ["MacBook Air M3", "laptop"],
      ["Наушники AirPods Pro", "headphones"],
      ["PlayStation 5", "gamepad"],
      ["Диван угловой «Оскар»", "couch"],
      ["Кухонный гарнитур", "couch"],
      ["Кровать двуспальная", "bed"],
      ["Шины Michelin R16, 4 шт", "car"],
      ["Стиральная машина LG", "box"],
      ["Морозильная камера Indesit", "box"],
      ["Встроенный ТВ-тюнер", "tv"],
      ["Утюг Philips", "box"],
      [null, "box"],
    ];
    for (const [title, art] of cases) expect([title, goodsArt(title)]).toEqual([title, art]);
  });
});
