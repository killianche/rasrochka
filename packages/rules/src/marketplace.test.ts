import { describe, expect, it } from "vitest";
import { MARKETPLACE, MARKETPLACE_SECTIONS, marketplaceSectionOf } from "./marketplace";

describe("витрина площадки: разделы по названию", () => {
  it("товары демо попадают в свои разделы; первый подошедший — главный", () => {
    expect(marketplaceSectionOf("Samsung Galaxy A55 8/256 ГБ")).toBe("phones");
    expect(marketplaceSectionOf("Наушники Apple AirPods Pro 2")).toBe("phones");
    expect(marketplaceSectionOf("Телевизор LG 55″ 4K Smart TV")).toBe("electronics");
    expect(marketplaceSectionOf("Ноутбук Lenovo IdeaPad Slim 3")).toBe("electronics");
    // «Тумба под телевизор» — мебель: раздел мебели раньше.
    expect(marketplaceSectionOf("Тумба под телевизор «Лофт»")).toBe("furniture");
    expect(marketplaceSectionOf("Обеденная группа «Ривьера»: стол и 4 стула")).toBe("furniture");
    expect(marketplaceSectionOf("Ковёр «Персия», 3 × 4 м")).toBe("furniture");
    expect(marketplaceSectionOf("Электрочайник Xiaomi")).toBe("appliances");
    expect(marketplaceSectionOf("Газовая плита Gefest, 4 конфорки")).toBe("appliances");
    expect(marketplaceSectionOf("Стиральная машина LG F2J3, 6 кг")).toBe("appliances");
    expect(marketplaceSectionOf("Подарочный сертификат")).toBeNull();
  });

  it("ключи разделов уникальны, страница не больше предела", () => {
    expect(new Set(MARKETPLACE_SECTIONS).size).toBe(MARKETPLACE.sections.length);
    expect(MARKETPLACE.pageSize).toBeLessThanOrEqual(MARKETPLACE.pageMax);
  });
});
