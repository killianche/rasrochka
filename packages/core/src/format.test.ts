import { describe, expect, it } from "vitest";
import { formatRub, rubAccessibilityLabel } from "./format";

const NB = " ";

describe("formatRub", () => {
  it("целые рубли: разряды и рубль через неразрывный пробел", () => {
    expect(formatRub(5246800n)).toBe(`52${NB}468${NB}₽`);
    expect(formatRub(8496800n)).toBe(`84${NB}968${NB}₽`);
    expect(formatRub(120000000n)).toBe(`1${NB}200${NB}000${NB}₽`);
  });
  it("мелкие суммы и ноль", () => {
    expect(formatRub(0n)).toBe(`0${NB}₽`);
    expect(formatRub(99900n)).toBe(`999${NB}₽`);
  });
  it("копейки показываются, только если они есть", () => {
    expect(formatRub(551880n)).toBe(`5${NB}518,80${NB}₽`);
    expect(formatRub(5n)).toBe(`0,05${NB}₽`);
  });
  it("отрицательная сумма — со знаком минус", () => {
    expect(formatRub(-710000n)).toBe(`−7${NB}100${NB}₽`);
  });
});

describe("rubAccessibilityLabel", () => {
  it("число без разрядных пробелов и правильная форма слова", () => {
    expect(rubAccessibilityLabel(5246800n)).toBe("52468 рублей");
    expect(rubAccessibilityLabel(100n)).toBe("1 рубль");
    expect(rubAccessibilityLabel(2200n)).toBe("22 рубля");
    expect(rubAccessibilityLabel(1100n)).toBe("11 рублей");
    expect(rubAccessibilityLabel(11100n)).toBe("111 рублей");
    expect(rubAccessibilityLabel(0n)).toBe("0 рублей");
  });
  it("копейки словами", () => {
    expect(rubAccessibilityLabel(551880n)).toBe("5518 рублей 80 копеек");
    expect(rubAccessibilityLabel(101n)).toBe("1 рубль 1 копейка");
    expect(rubAccessibilityLabel(3n)).toBe("0 рублей 3 копейки");
  });
  it("отрицательная сумма", () => {
    expect(rubAccessibilityLabel(-100n)).toBe("минус 1 рубль");
  });
});
