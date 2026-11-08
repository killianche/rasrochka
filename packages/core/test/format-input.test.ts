import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseRubInput, rubDecimal, rubInputText } from "../src/format";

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

describe("rubDecimal — рубли для файла Excel (цикл 11)", () => {
  it("копейки всегда двумя знаками, знак минус, ноль", () => {
    expect(rubDecimal(12345678n)).toBe("123456.78");
    expect(rubDecimal(710000n)).toBe("7100.00");
    expect(rubDecimal(5n)).toBe("0.05");
    expect(rubDecimal(-5n)).toBe("-0.05");
    expect(rubDecimal(0n)).toBe("0.00");
  });
  it("свойство: строка обратно даёт те же копейки, Number — то же десятичное число", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 13n), max: 10n ** 13n }), (kop) => {
        const s = rubDecimal(kop);
        expect(BigInt(s.replace(".", ""))).toBe(kop);
        // Сумма до 100 млрд ₽ — 15 значащих цифр: Number хранит её без потерь.
        expect(Number(s).toFixed(2)).toBe(s);
      }),
    );
  });
});
