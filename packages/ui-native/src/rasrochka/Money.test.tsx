import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { fitScale, Money } from "./Money";

describe("Money", () => {
  it("5246800n → «52 468 ₽»: разряды и рубль через неразрывный пробел", () => {
    const r = renderWithTheme(<Money kop={5246800n} />);
    const el = r.getByLabelText("52468 рублей");
    expect(el.textContent).toBe(`52${NB}468${NB}₽`);
    expect(el.textContent).not.toMatch(/ /);
  });

  it("читалка слышит сумму словами", () => {
    const r = renderWithTheme(<Money kop={710000n} />);
    expect(r.getByLabelText("7100 рублей").textContent).toBe(`7${NB}100${NB}₽`);
  });

  it("копейки показываются и читаются, только если они есть", () => {
    const r = renderWithTheme(<Money kop={551880n} />);
    expect(r.getByLabelText("5518 рублей 80 копеек").textContent).toBe(`5${NB}518,80${NB}₽`);
  });

  it("цифры табличные — колонки сумм ровные", () => {
    const r = renderWithTheme(<Money kop={5246800n} />);
    expect(getComputedStyle(r.getByLabelText("52468 рублей")).fontVariant).toBe("tabular-nums");
  });

  it("варианты: display — главная сумма 48, strong — сумма в строке 16/600", () => {
    const r = renderWithTheme(
      <>
        <Money kop={8496800n} variant="display" />
        <Money kop={710000n} variant="strong" />
      </>,
    );
    const display = getComputedStyle(r.getByLabelText("84968 рублей"));
    expect(display.fontSize).toBe("48px");
    const strong = getComputedStyle(r.getByLabelText("7100 рублей"));
    expect(strong.fontSize).toBe("16px");
    expect(strong.fontFamily).toContain("Inter_600SemiBold");
  });

  it("главная сумма не переносится: одна строка с ужатием (Dynamic Type ×2, ширина 360)", () => {
    const r = renderWithTheme(<Money kop={8496800n} variant="display" />, {
      initialLargeText: true,
    });
    const el = r.getByLabelText("84968 рублей");
    expect(propOf(el, "numberOfLines")).toBe(1);
    expect(propOf(el, "adjustsFontSizeToFit")).toBe(true);
    expect(propOf(el, "minimumFontScale")).toBeGreaterThan(0);
  });

  it("fitScale: помещается — 1; шире строки — доля ширины, но не меньше предела", () => {
    expect(fitScale(300, 250)).toBe(1);
    expect(fitScale(296, 310)).toBeCloseTo(295 / 310, 5);
    expect(fitScale(100, 1000)).toBe(0.5);
    expect(fitScale(0, 310)).toBe(1);
  });
});
