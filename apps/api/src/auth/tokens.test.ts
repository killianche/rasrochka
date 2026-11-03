import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import {
  ACCESS_TTL_SEC,
  AccessTokens,
  generateOtpCode,
  issueRefreshToken,
  otpCodeHash,
  otpCodeMatches,
  parseRefreshToken,
} from "./tokens";

const SECRET = "synthetic-jwt-secret-for-tests-0123456789";
const SID = "6f1c1c3e-2d2a-4a8e-9d55-0b0f6d1a7c11";
const UID = "0d8f8a52-4f39-4f4e-8a8f-5d9e2b1c3a44";
const T0 = Date.UTC(2026, 10, 2, 12, 0, 0);

describe("access JWT", () => {
  it("живёт 15 минут", () => {
    expect(ACCESS_TTL_SEC).toBe(900);
  });

  it("подписанный токен читается обратно со всеми полями", async () => {
    const tokens = new AccessTokens(SECRET, () => T0);
    const { token, expiresAt } = await tokens.sign({
      userId: UID,
      sessionId: SID,
      surface: "business",
      orgId: "9b2e7f00-5a1c-4d3e-8f00-1a2b3c4d5e6f",
      role: "cashier",
    });
    expect(expiresAt.getTime()).toBe(T0 + 15 * 60_000);
    expect(await tokens.verify(token)).toEqual({
      ok: true,
      claims: {
        userId: UID,
        sessionId: SID,
        surface: "business",
        orgId: "9b2e7f00-5a1c-4d3e-8f00-1a2b3c4d5e6f",
        role: "cashier",
      },
    });
  });

  it("без магазина orgId и role не появляются", async () => {
    const tokens = new AccessTokens(SECRET, () => T0);
    const { token } = await tokens.sign({ userId: UID, sessionId: SID, surface: "client" });
    expect(await tokens.verify(token)).toEqual({
      ok: true,
      claims: { userId: UID, sessionId: SID, surface: "client" },
    });
  });

  it("через 15 минут токен истёк, за минуту до — ещё действует", async () => {
    const { token } = await new AccessTokens(SECRET, () => T0).sign({
      userId: UID,
      sessionId: SID,
      surface: "client",
    });
    const later = (ms: number) => new AccessTokens(SECRET, () => T0 + ms);
    expect((await later(14 * 60_000).verify(token)).ok).toBe(true);
    expect(await later(15 * 60_000 + 1_000).verify(token)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("токен с чужим секретом не принимается", async () => {
    const { token } = await new AccessTokens(
      "another-synthetic-secret-0123456789abcd",
      () => T0,
    ).sign({ userId: UID, sessionId: SID, surface: "client" });
    expect(await new AccessTokens(SECRET, () => T0).verify(token)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("подменённые данные в токене не принимаются", async () => {
    const tokens = new AccessTokens(SECRET, () => T0);
    const { token } = await tokens.sign({ userId: UID, sessionId: SID, surface: "client" });
    const [header, payload, signature] = token.split(".");
    const forged = JSON.parse(Buffer.from(payload as string, "base64url").toString());
    forged.surface = "business";
    const tampered = `${header}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${signature}`;
    expect(await tokens.verify(tampered)).toEqual({ ok: false, reason: "invalid" });
  });

  it("токен без подписи (alg: none) не принимается", async () => {
    const tokens = new AccessTokens(SECRET, () => T0);
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(T0 / 1000);
    const unsigned = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: UID, sid: SID, surface: "client", exp: now + 60 })}.`;
    expect(await tokens.verify(unsigned)).toEqual({ ok: false, reason: "invalid" });
  });

  it("токен нашим секретом, но без sid и surface, не принимается", async () => {
    const now = Math.floor(T0 / 1000);
    const bare = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(UID)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(new TextEncoder().encode(SECRET));
    expect(await new AccessTokens(SECRET, () => T0).verify(bare)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("мусор вместо токена — invalid, а не исключение", async () => {
    expect(await new AccessTokens(SECRET).verify("not-a-jwt")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("refresh-токен", () => {
  it("содержит id сессии и разбирается обратно в тот же хэш", () => {
    const issued = issueRefreshToken(SID);
    expect(issued.token.startsWith(`${SID}.`)).toBe(true);
    expect(parseRefreshToken(issued.token)).toEqual({ sessionId: SID, hash: issued.hash });
  });

  it("хэш не совпадает с самим секретом и у каждого выпуска свой", () => {
    const a = issueRefreshToken(SID);
    const b = issueRefreshToken(SID);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
    expect(a.token).not.toContain(a.hash);
  });

  it.each([
    ["пустой", ""],
    ["без точки", SID],
    ["id не uuid", "abc.def"],
    ["пустой секрет", `${SID}.`],
  ])("неверный формат отклоняется: %s", (_name, token) => {
    expect(parseRefreshToken(token)).toBeNull();
  });
});

describe("код входа", () => {
  const OTP_SECRET = "synthetic-otp-secret-for-tests-0123456789";
  const OTP_ID = "1c7c4c1e-0b9a-4f3d-9e2a-7d6c5b4a3f21";

  it("шесть цифр", () => {
    for (let i = 0; i < 50; i++) expect(generateOtpCode()).toMatch(/^\d{6}$/);
  });

  it("в базу идёт HMAC: верный код совпадает, неверный — нет", () => {
    const hash = otpCodeHash(OTP_SECRET, OTP_ID, "123456");
    expect(hash).not.toContain("123456");
    expect(otpCodeMatches(OTP_SECRET, OTP_ID, "123456", hash)).toBe(true);
    expect(otpCodeMatches(OTP_SECRET, OTP_ID, "123457", hash)).toBe(false);
  });

  it("тот же код к другой попытке входа не подходит", () => {
    const hash = otpCodeHash(OTP_SECRET, OTP_ID, "123456");
    expect(otpCodeMatches(OTP_SECRET, "2d8d5d2f-1cab-4e4e-8f3b-8e7d6c5b4a32", "123456", hash)).toBe(
      false,
    );
  });

  it("без секрета сервера хэш не подобрать: другой секрет — другой хэш", () => {
    expect(otpCodeHash(OTP_SECRET, OTP_ID, "123456")).not.toBe(
      otpCodeHash("other-synthetic-otp-secret-0123456789abc", OTP_ID, "123456"),
    );
  });
});
