// Картинки: список и папка совпадают, каждая лёгкая, всего не больше тридцати,
// лицензия лежит рядом (цикл 12).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { goodsArt, ILLUSTRATION_NAMES, ILLUSTRATIONS } from "./index";

const FILES = path.join(import.meta.dirname, "..", "files");

describe("объёмные картинки", () => {
  const webp = fs.readdirSync(FILES).filter((f) => f.endsWith(".webp"));

  it("в папке — ровно картинки из списка", () => {
    expect(webp.map((f) => f.replace(/\.webp$/, "")).sort()).toEqual(
      [...ILLUSTRATION_NAMES].sort(),
    );
    expect(Object.keys(ILLUSTRATIONS).sort()).toEqual([...ILLUSTRATION_NAMES].sort());
  });

  it("не больше 30 штук, каждая ≤ 30 КБ", () => {
    expect(webp.length).toBeLessThanOrEqual(30);
    for (const f of webp)
      expect(fs.statSync(path.join(FILES, f)).size).toBeLessThanOrEqual(30 * 1024);
  });

  it("у каждой записано, где она используется", () => {
    for (const name of ILLUSTRATION_NAMES)
      expect(ILLUSTRATIONS[name].usedIn.length).toBeGreaterThan(0);
  });

  it("лицензия MIT и источник лежат рядом", () => {
    expect(fs.readFileSync(path.join(FILES, "LICENSE"), "utf8")).toMatch(/MIT License/);
    expect(fs.readFileSync(path.join(FILES, "SOURCES.md"), "utf8")).toMatch(/fluentui-emoji/);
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
