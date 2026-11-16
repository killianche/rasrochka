import { describe, expect, it } from "vitest";
import { shortGoodsName } from "./goods";

describe("короткое название товара (5б «Сейфа»)", () => {
  it("характеристики после запятой и в скобках уходят", () => {
    expect(shortGoodsName("iPhone 16 Pro, 256 ГБ")).toBe("iPhone 16 Pro");
    expect(shortGoodsName("Стиральная машина Samsung, 7 кг")).toBe("Стиральная машина Samsung");
    expect(shortGoodsName("Холодильник Atlant (белый, 2 камеры)")).toBe("Холодильник Atlant");
    expect(shortGoodsName("Ноутбук Lenovo / 16 ГБ / SSD")).toBe("Ноутбук Lenovo");
  });

  it("короткое не трогает, кавычки в названии остаются", () => {
    expect(shortGoodsName("Диван угловой «Верона»")).toBe("Диван угловой «Верона»");
    expect(shortGoodsName("Пылесос Dyson V15")).toBe("Пылесос Dyson V15");
  });

  it("длинное режет по слову и ставит многоточие", () => {
    const s = shortGoodsName("Телевизор Samsung 50 QLED Smart TV 4K Ultra HD");
    expect(s).toBe("Телевизор Samsung 50 QLED…");
    expect(s.length).toBeLessThanOrEqual(29);
  });

  it("одно длинное слово — режет по длине; пустое и запятая в начале — как есть", () => {
    expect(shortGoodsName("Электрогазобетонопарогенератороустановка")).toBe(
      "Электрогазобетонопарогенерат…",
    );
    expect(shortGoodsName("  ")).toBe("");
    expect(shortGoodsName(", белый")).toBe(", белый");
  });
});
