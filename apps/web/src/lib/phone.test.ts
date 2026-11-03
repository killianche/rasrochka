import { describe, expect, it } from "vitest";
import { formatPhone, isMobileNational, parsePhoneInput, toE164 } from "./phone";

describe("parsePhoneInput — национальные 10 цифр из любого ввода", () => {
  it.each([
    ["+7 (928) 123-45-67", "9281234567"],
    ["+79281234567", "9281234567"],
    ["89281234567", "9281234567"],
    ["8 928 123 45 67", "9281234567"],
    ["8-928-123-45-67", "9281234567"],
    ["7 928 1234567", "9281234567"],
    ["9281234567", "9281234567"],
    ["  +7 928 123 45 67  ", "9281234567"],
    ["тел.: 8 (928) 123-45-67", "9281234567"],
  ])("вставка «%s» → %s", (input, national) => {
    expect(parsePhoneInput(input)).toBe(national);
  });

  it("первая 8 или 7 при наборе — это код страны, а не цифра номера", () => {
    expect(parsePhoneInput("8")).toBe("");
    expect(parsePhoneInput("89")).toBe("9");
    expect(parsePhoneInput("7928")).toBe("928");
  });

  it("набор поверх маски: префикс +7 не попадает в номер", () => {
    expect(parsePhoneInput("+7 (9")).toBe("9");
    expect(parsePhoneInput("+7 (928) 1")).toBe("9281");
    expect(parsePhoneInput("+7 (")).toBe("");
  });

  it("лишние цифры отбрасываются", () => {
    expect(parsePhoneInput("+7 (928) 123-45-6789")).toBe("9281234567");
  });
});

describe("formatPhone — маска +7 (928) 123-45-67 по мере ввода", () => {
  it.each([
    ["", ""],
    ["9", "+7 (9"],
    ["928", "+7 (928"],
    ["9281", "+7 (928) 1"],
    ["928123", "+7 (928) 123"],
    ["9281234", "+7 (928) 123-4"],
    ["92812345", "+7 (928) 123-45"],
    ["928123456", "+7 (928) 123-45-6"],
    ["9281234567", "+7 (928) 123-45-67"],
  ])("%s → «%s»", (national, formatted) => {
    expect(formatPhone(national)).toBe(formatted);
  });
});

describe("номер для API", () => {
  it("мобильный — 10 цифр с 9 в начале", () => {
    expect(isMobileNational("9281234567")).toBe(true);
    expect(isMobileNational("928123456")).toBe(false);
    expect(isMobileNational("8732223344")).toBe(false);
  });

  it("E.164 как users.phone в базе", () => {
    expect(toE164("9281234567")).toBe("+79281234567");
  });
});
