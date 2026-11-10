// Ш8: подпись даты под столбиком. При обычном шрифте — одна строка с ужатием;
// на крупном одна строка резалась многоточием («5 но…»), поэтому там она
// переносится в две строки без ограничения числа строк.

import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { renderWithTheme } from "../testing/renderWithTheme";
import { Bars, type BarsItem } from "./Bars";

const items: BarsItem[] = [
  { key: "a", label: "5 нояб.", fullLabel: "5–11 ноября", amountKop: 4_300_000, count: 3 },
  { key: "b", label: "12 нояб.", fullLabel: "12–18 ноября", amountKop: 0, count: 0 },
  { key: "c", label: "19 нояб.", fullLabel: "19–25 ноября", amountKop: 1_200_000, count: 1 },
];

describe("Bars: подпись даты под столбиком", () => {
  it("при обычном шрифте — одна строка с ужатием", () => {
    const r = renderWithTheme(<Bars title="Придёт" items={items} />, {
      initialReduceMotion: true,
    });
    const label = r.getByText("5 нояб.");
    expect(propOf(label, "numberOfLines")).toBe(1);
    expect(propOf(label, "adjustsFontSizeToFit")).toBe(true);
  });

  it("на крупном шрифте — без numberOfLines: 1, переносится целиком", () => {
    const r = renderWithTheme(<Bars title="Придёт" items={items} />, {
      initialReduceMotion: true,
      initialLargeText: true,
    });
    for (const item of items) {
      const label = r.getByText(item.label);
      expect(propOf(label, "numberOfLines")).toBeUndefined();
      expect(propOf(label, "adjustsFontSizeToFit")).toBeUndefined();
    }
  });
});
