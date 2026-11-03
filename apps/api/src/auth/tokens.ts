// Токены входа (docs/10 §4.2): access JWT на 15 минут и refresh на 90 дней.
// Access — HS256 (jose), в нём пользователь, сессия, поверхность и, после
// выбора магазина, магазин и роль. Refresh — «<id сессии>.<случайный секрет>»:
// в базе только SHA-256 секрета, по id сессии понятно, чья цепочка, — повтор
// старого refresh отзывает её целиком.
// Код входа хранится в базе как HMAC, привязанный к попытке входа (otp_codes.id).
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { z } from "zod";

export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_DAYS = 90;
const ISSUER = "rasrochka-api";
const AUDIENCE = "rasrochka-apps";

export const TOKEN_SURFACES = ["client", "business"] as const;
export type TokenSurface = (typeof TOKEN_SURFACES)[number];
export const ORG_ROLES = ["owner", "manager", "cashier", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export interface AccessClaims {
  userId: string;
  sessionId: string;
  surface: TokenSurface;
  orgId?: string;
  role?: OrgRole;
}

export type VerifyResult =
  | { ok: true; claims: AccessClaims }
  | { ok: false; reason: "expired" | "invalid" };

const payloadSchema = z.object({
  sub: z.guid(),
  sid: z.guid(),
  surface: z.enum(TOKEN_SURFACES),
  orgId: z.guid().optional(),
  role: z.enum(ORG_ROLES).optional(),
});

export class AccessTokens {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly now: () => number = Date.now,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async sign(claims: AccessClaims): Promise<{ token: string; expiresAt: Date }> {
    const issuedAt = Math.floor(this.now() / 1000);
    const expiresAt = issuedAt + ACCESS_TTL_SEC;
    const org = claims.orgId === undefined ? {} : { orgId: claims.orgId, role: claims.role };
    const token = await new SignJWT({ sid: claims.sessionId, surface: claims.surface, ...org })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresAt)
      .sign(this.key);
    return { token, expiresAt: new Date(expiresAt * 1000) };
  }

  /** Только HS256 нашим ключом, наш издатель и получатель, все поля на месте. */
  async verify(token: string): Promise<VerifyResult> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ["HS256"],
        issuer: ISSUER,
        audience: AUDIENCE,
        currentDate: new Date(this.now()),
      });
      const parsed = payloadSchema.safeParse(payload);
      if (!parsed.success) return { ok: false, reason: "invalid" };
      const { sub, sid, surface, orgId, role } = parsed.data;
      const org = orgId === undefined ? {} : { orgId, role };
      return { ok: true, claims: { userId: sub, sessionId: sid, surface, ...org } };
    } catch (error) {
      if (error instanceof errors.JWTExpired) return { ok: false, reason: "expired" };
      return { ok: false, reason: "invalid" };
    }
  }
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET = /^[A-Za-z0-9_-]{32,}$/;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Новый refresh для сессии: токен — клиенту, хэш — в sessions.refresh_token_hash. */
export function issueRefreshToken(sessionId: string): { token: string; hash: string } {
  const secret = randomBytes(32).toString("base64url");
  return { token: `${sessionId}.${secret}`, hash: sha256(secret) };
}

export function parseRefreshToken(token: string): { sessionId: string; hash: string } | null {
  const dot = token.indexOf(".");
  if (dot < 0) return null;
  const sessionId = token.slice(0, dot);
  const secret = token.slice(dot + 1);
  if (!GUID.test(sessionId) || !SECRET.test(secret)) return null;
  return { sessionId: sessionId.toLowerCase(), hash: sha256(secret) };
}

/** Сравнение хэшей за постоянное время. */
export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/** Шесть случайных цифр (криптостойкий генератор). */
export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** HMAC кода, привязанный к попытке входа: тот же код к другой попытке не подойдёт. */
export function otpCodeHash(secret: string, otpId: string, code: string): string {
  return createHmac("sha256", secret).update(`${otpId}|${code}`).digest("hex");
}

export function otpCodeMatches(secret: string, otpId: string, code: string, hash: string): boolean {
  return sameHash(otpCodeHash(secret, otpId, code), hash);
}
