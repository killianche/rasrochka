import { describe, expect, it } from "vitest";
import { parseRubInput, rubInputText } from "../src/format";

describe("parseRubInput — сумма из поля", () => {
  it("пробелы, неразрывные пробелы, знак ₽, точка и запятая", () => {
    expect(parseRubInput("7 100")).toBe(710000n);
    expect(parseRubInput("7 100 ₽")).toBe(710000n);
    expect(parseRubInput("7100,5")).toBe(710050n);
    expect(parseRubInput("7100.05")).toBe(710005n);
  });
  it("пусто, ноль, мусор, лишние цифры — null", () => {
    expect(parseRubInput("")).toBeNull();
    expect(parseRubInput("0")).toBeNull();
    expect(parseRubInput("7,100,00")).toBeNull();
    expect(parseRubInput("1234567890")).toBeNull();
    expect(parseRubInput("12,345")).toBeNull();
  });
});

describe("rubInputText — значение поля", () => {
  it("рубли без копеек и с копейками", () => {
    expect(rubInputText(710000n)).toBe("7 100");
    expect(rubInputText(710005n)).toBe("7 100,05");
  });
});
