import { describe, expect, it } from "vitest";
import { count, formatDate, formatPhoneE164, list, plural } from "./format";

describe("склонение", () => {
  it("совпадает с Intl.PluralRules('ru') на 0…2000", () => {
    const rules = new Intl.PluralRules("ru");
    const pick = { one: "one", few: "few", many: "many" } as Record<string, string>;
    for (let n = 0; n <= 2000; n++) {
      expect(plural(n, "one", "few", "many")).toBe(pick[rules.select(n)]);
    }
  });
  it("числа с разрядами и bigint", () => {
    expect(count(10000, "строка", "строки", "строк")).toBe("10 000 строк");
    expect(plural(21n, "рубль", "рубля", "рублей")).toBe("рубль");
  });
});

it("список и телефон", () => {
  expect(list(["владельцу", "продавцу"])).toBe("владельцу и продавцу");
  expect(list(["а", "б", "в"])).toBe("а, б и в");
  expect(formatPhoneE164("+79281112233")).toBe("+7 (928) 111-22-33");
});

it("дата без времени — тот же календарный день в любом поясе", () => {
  expect(formatDate("1990-05-01")).toBe("1 мая 1990 г.");
});
