// @vitest-environment node
import { describe, expect, it } from "vitest";
import { speakable } from "./speech";

const NB = " ";

describe("speakable — текст для читалки", () => {
  it("суммы с рублём — словами: число целиком и «рублей»", () => {
    expect(speakable(`Оплачено 14${NB}200${NB}₽ из 42${NB}468${NB}₽`)).toBe(
      "Оплачено 14200 рублей из 42468 рублей",
    );
    expect(speakable(`5${NB}дек, 7${NB}100${NB}₽`)).toBe(`5${NB}дек, 7100 рублей`);
  });

  it("копейки и один рубль", () => {
    expect(speakable(`5${NB}518,80${NB}₽`)).toBe("5518 рублей 80 копеек");
    expect(speakable(`1${NB}₽`)).toBe("1 рубль");
  });

  it("числа с разрядами без рубля — слитно, чтобы читалка не дробила их", () => {
    expect(speakable(`от 9${NB}198 до 36${NB}792${NB}₽`)).toBe("от 9198 до 36792 рубля");
  });

  it("текст без сумм не меняется", () => {
    expect(speakable(`Просрочка 3${NB}дня`)).toBe(`Просрочка 3${NB}дня`);
    expect(speakable("+7 (928) 123-45")).toBe("+7 (928) 123-45");
  });
});
