import { describe, expect, it } from "vitest";
import {
  deviceBodySchema,
  errorResponseSchema,
  otpStartResponseSchema,
  otpVerifyBodySchema,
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
