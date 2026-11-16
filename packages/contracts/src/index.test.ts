import { describe, expect, it } from "vitest";
import {
  deviceBodySchema,
  errorResponseSchema,
  orgRegisterBodySchema,
  otpStartResponseSchema,
  otpVerifyBodySchema,
  tariffReplaceBodySchema,
  tariffSchema,
} from "./index";

const OTP_ID = "169c7157-fb46-4c86-9e5d-3a67465bc742";

describe("схемы входа", () => {
  it("код — ровно шесть цифр; для звонка кода нет вовсе", () => {
    expect(
      otpVerifyBodySchema.safeParse({ otpId: OTP_ID, code: "123456", app: "client" }).success,
    ).toBe(true);
    expect(otpVerifyBodySchema.safeParse({ otpId: OTP_ID, app: "business" }).success).toBe(true);
    expect(
      otpVerifyBodySchema.safeParse({ otpId: OTP_ID, code: "12345", app: "client" }).success,
    ).toBe(false);
    expect(
      otpVerifyBodySchema.safeParse({ otpId: OTP_ID, code: "12345a", app: "client" }).success,
    ).toBe(false);
  });

  it("вход только из клиентского или бизнес-приложения", () => {
    expect(otpVerifyBodySchema.safeParse({ otpId: OTP_ID, app: "admin" }).success).toBe(false);
  });

  it("ответ start: у кода нет номера для звонка, у звонка — есть", () => {
    const base = { otpId: OTP_ID, expiresInSec: 300, resendInSec: 60 };
    expect(otpStartResponseSchema.safeParse({ method: "code", ...base }).success).toBe(true);
    expect(otpStartResponseSchema.safeParse({ method: "call", ...base }).success).toBe(false);
    expect(
      otpStartResponseSchema.safeParse({
        method: "call",
        ...base,
        callPhone: "78007779999",
        callPhonePretty: "8-800-777-9999",
      }).success,
    ).toBe(true);
  });

  it("устройство: только apns, fcm, rustore на ios или android", () => {
    const device = { provider: "rustore", token: "t", app: "client", platform: "android" };
    expect(deviceBodySchema.safeParse(device).success).toBe(true);
    expect(deviceBodySchema.safeParse({ ...device, provider: "webpush" }).success).toBe(false);
    expect(deviceBodySchema.safeParse({ ...device, platform: "web" }).success).toBe(false);
  });
});

describe("формат ошибки", () => {
  it("code и message обязательны, details — по желанию", () => {
    expect(errorResponseSchema.safeParse({ error: { code: "x", message: "y" } }).success).toBe(
      true,
    );
    expect(errorResponseSchema.safeParse({ error: { code: "x" } }).success).toBe(false);
  });
});

describe("регистрация магазина", () => {
  const ok = { kind: "store", name: "Электроника Назрань" };

  it("обязательны только тип и название; название обрезается по краям", () => {
    const parsed = orgRegisterBodySchema.safeParse({ ...ok, name: "  Мебель Магас  " });
    expect(parsed.success && parsed.data.name).toBe("Мебель Магас");
    expect(orgRegisterBodySchema.safeParse({ name: ok.name }).success).toBe(false);
    expect(orgRegisterBodySchema.safeParse({ ...ok, kind: "bank" }).success).toBe(false);
  });

  it("название — от 2 до 120 символов после обрезки", () => {
    expect(orgRegisterBodySchema.safeParse({ ...ok, name: " А " }).success).toBe(false);
    expect(orgRegisterBodySchema.safeParse({ ...ok, name: "Я".repeat(121) }).success).toBe(false);
    expect(orgRegisterBodySchema.safeParse({ ...ok, name: "Я".repeat(120) }).success).toBe(true);
  });

  it("длина — в символах, не в UTF-16; невидимые и управляющие символы запрещены", () => {
    expect(orgRegisterBodySchema.safeParse({ ...ok, name: "😀" }).success).toBe(false);
    expect(orgRegisterBodySchema.safeParse({ ...ok, name: "😀😀" }).success).toBe(true);
    for (const name of ["Мага\u0000зин", "Мага\u200Bзин", "\u202Eнизам", "Мага\tзин"]) {
      expect(orgRegisterBodySchema.safeParse({ ...ok, name }).success).toBe(false);
    }
    expect(orgRegisterBodySchema.safeParse({ ...ok, address: "ул.\u200BМира" }).success).toBe(
      false,
    );
  });

  it("ИНН — 10 или 12 цифр", () => {
    expect(orgRegisterBodySchema.safeParse({ ...ok, inn: "0601012345" }).success).toBe(true);
    expect(orgRegisterBodySchema.safeParse({ ...ok, inn: "060101234567" }).success).toBe(true);
    expect(orgRegisterBodySchema.safeParse({ ...ok, inn: "06010123456" }).success).toBe(false);
    expect(orgRegisterBodySchema.safeParse({ ...ok, inn: "06010l2345" }).success).toBe(false);
  });
});

describe("название условий видят покупатели (D-054)", () => {
  const name = tariffReplaceBodySchema.shape.name;
  it("без знака % и слов, которых нет в исламской рассрочке", () => {
    expect(name.safeParse("Экспресс").success).toBe(true);
    for (const bad of [
      "Рассрочка 0 %",
      "Без процентов",
      "Кредит на 12 мес",
      "Заём",
      "Без переплаты",
    ]) {
      expect(name.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("ответ со старым названием не падает", () => {
    expect(tariffSchema.shape.name.safeParse("Старое 0 %").success).toBe(true);
  });
});
