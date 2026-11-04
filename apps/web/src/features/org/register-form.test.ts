import { describe, expect, it } from "vitest";
import { ApiFailure } from "@/api/errors";
import { EMPTY_VALUES, serverFieldErrors, toRequest, validate } from "./register-form";

const filled = { ...EMPTY_VALUES, name: "Электроника Назрань" };

describe("проверка формы регистрации", () => {
  it("достаточно названия; остальное необязательно", () => {
    expect(validate(filled)).toEqual({});
  });

  it("название — обязательно, от 2 до 120 символов после обрезки", () => {
    expect(validate(EMPTY_VALUES).name).toBe("Введите название магазина");
    expect(validate({ ...filled, name: "   " }).name).toBe("Введите название магазина");
    expect(validate({ ...filled, name: " Я " }).name).toBe("Название — хотя бы 2 буквы");
    expect(validate({ ...filled, name: "Я".repeat(121) }).name).toBe("Не длиннее 120 символов");
  });

  it("длина — в символах, как у API; служебные символы не пропускаем", () => {
    expect(validate({ ...filled, name: "😀" }).name).toBe("Название — хотя бы 2 буквы");
    expect(validate({ ...filled, name: "😀😀" }).name).toBeUndefined();
    expect(validate({ ...filled, name: "Мага\u200Bзин" }).name).toMatch(/служебные символы/);
    expect(validate({ ...filled, address: "\u202Eнизам" }).address).toMatch(/служебные символы/);
  });

  it("ИНН — 10 или 12 цифр", () => {
    expect(validate({ ...filled, inn: "0601012345" }).inn).toBeUndefined();
    expect(validate({ ...filled, inn: "060101234567" }).inn).toBeUndefined();
    expect(validate({ ...filled, inn: "06010123456" }).inn).toBe(
      "ИНН — 10 цифр у организации или 12 у ИП",
    );
  });

  it("телефон — полный мобильный, если указан", () => {
    expect(validate({ ...filled, phone: "928111" }).phone).toBe(
      "Введите номер полностью: 10 цифр после +7",
    );
    expect(validate({ ...filled, phone: "8732223344" }).phone).toBe(
      "Нужен мобильный номер — он начинается с 9",
    );
    expect(validate({ ...filled, phone: "9281112233" }).phone).toBeUndefined();
  });

  it("в запрос не уходят пустые поля; телефон — в виде +7…", () => {
    expect(toRequest({ ...filled, name: "  Электроника Назрань ", address: "  " })).toEqual({
      kind: "store",
      name: "Электроника Назрань",
    });
    expect(
      toRequest({
        kind: "installment_company",
        name: "Баракат",
        inn: "0601012345",
        address: "Магас",
        phone: "9281112233",
        ownerName: "",
      }),
    ).toEqual({
      kind: "installment_company",
      name: "Баракат",
      inn: "0601012345",
      address: "Магас",
      phone: "+79281112233",
    });
  });

  it("ошибки сервера 400 ложатся на поля, чужие поля пропускаются", () => {
    const failure = new ApiFailure({
      kind: "rejected",
      status: 400,
      code: "request.invalid",
      message: "Неверные данные запроса",
      details: [
        { field: "body.inn", message: "Invalid string" },
        { field: "body.kind", message: "Invalid option" },
      ],
    });
    expect(serverFieldErrors(failure)).toEqual({ inn: "ИНН — 10 цифр у организации или 12 у ИП" });
    expect(serverFieldErrors(new Error("x"))).toEqual({});
  });
});
