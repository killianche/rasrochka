// Синтетические данные тестов: номера +7 928 000-00-0X, магазины из макетов.

export const OTP_ID = "0190a000-0000-7000-8000-0000000000a1";
export const USER_ID = "0190a000-0000-7000-8000-0000000000b1";
export const SHOP_ID = "0190a000-0000-7000-8000-0000000000c1";
export const SHOP2_ID = "0190a000-0000-7000-8000-0000000000c2";

export const TOKENS = {
  accessToken: "access-1",
  accessExpiresAt: "2026-11-02T12:15:00.000Z",
  refreshToken: "session-1.secret",
  refreshExpiresAt: "2027-01-31T12:00:00.000Z",
};

export const CODE_CHALLENGE = {
  method: "code" as const,
  otpId: OTP_ID,
  expiresInSec: 300,
  resendInSec: 60,
};

type Role = "owner" | "manager" | "cashier" | "viewer";
type OrgStatus = "pending" | "active" | "suspended" | "blocked" | "rejected";

export function meResponse(
  options: {
    role?: Role | null;
    orgs?: Array<{
      id: string;
      name: string;
      role: Role;
      status?: OrgStatus;
      reviewNote?: string | null;
    }>;
    platformRole?: string;
    /** Второй шаг: по умолчанию пройден, если роль платформы задана. */
    secondStep?: "verified" | "required" | "not_enrolled";
  } = {},
) {
  const role = options.role === undefined ? "manager" : options.role;
  const orgs =
    options.orgs ?? (role === null ? [] : [{ id: SHOP_ID, name: "Электроника Назрань", role }]);
  return {
    user: { id: USER_ID, phone: "+79280000001", displayName: null },
    surface: "business",
    org: role === null || orgs.length === 0 ? null : { id: orgs[0]?.id ?? SHOP_ID, role },
    orgs: orgs.map((org) => ({ status: "active", reviewNote: null, ...org })),
    needsIdentityLink: false,
    features: { marketplace: true },
    platform:
      options.platformRole === undefined
        ? null
        : { role: options.platformRole, secondStep: options.secondStep ?? "verified" },
  };
}

/** Буква клиента в ответах кабинета (цикл 10): по умолчанию «А», без «Не оформлять». */
export const MARK_A = {
  letter: "A" as const,
  reasons: ["Вовремя 3 из 3 платежей"],
  stop: null,
};
