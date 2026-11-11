import { describe, expect, it } from "vitest";
import { prefillFromQuery } from "./client-form";

describe("prefillFromQuery — набранное в поиске договора", () => {
  it("номер в любом виде → 10 цифр; ФИО — по порядку", () => {
    const r = prefillFromQuery("Котиев Ислам Русланович +7 (938) 123-45-67");
    expect(r.phone).toBe("9381234567");
    expect(r.values).toMatchObject({
      lastName: "Котиев",
      firstName: "Ислам",
      middleName: "Русланович",
    });
    expect(prefillFromQuery("89381234567").phone).toBe("9381234567");
  });

  it("двойная фамилия остаётся целой; коротких цифр нет — номера нет", () => {
    const r = prefillFromQuery("Абдул-Керимов Ислам 938");
    expect(r.phone).toBe("");
    expect(r.values.lastName).toBe("Абдул-Керимов");
    expect(r.values.firstName).toBe("Ислам");
  });
});
