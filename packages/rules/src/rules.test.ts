import { describe, expect, it } from "vitest";
import {
  canClient,
  canOrg,
  canPlatform,
  findForbiddenWords,
  ORG_ACTIONS,
  ORG_ROLES,
  ORG_STATUS_RULES,
  orgCan,
  PLATFORM_ACTIONS,
  PLATFORM_ROLES,
  sqlRules,
} from "./index";

describe("матрица прав", () => {
  it("в каждом действии — только известные роли, без повторов, хотя бы одна", () => {
    for (const roles of Object.values(ORG_ACTIONS)) {
      expect(roles.length).toBeGreaterThan(0);
      expect(new Set(roles).size).toBe(roles.length);
      for (const r of roles) expect(ORG_ROLES).toContain(r);
    }
    for (const roles of Object.values(PLATFORM_ACTIONS)) {
      for (const r of roles) expect(PLATFORM_ROLES).toContain(r);
    }
  });

  it("владелец может всё в магазине; нет роли — ничего", () => {
    for (const a of Object.keys(ORG_ACTIONS) as (keyof typeof ORG_ACTIONS)[]) {
      expect(canOrg("owner", a)).toBe(true);
      expect(canOrg(null, a)).toBe(false);
    }
    expect(canPlatform("support", "orgs.review")).toBe(false);
    expect(canPlatform("moderator", "orgs.review")).toBe(true);
  });
});

describe("статусы магазина", () => {
  it("менять можно только там, где можно читать; искать и фото — только где можно менять", () => {
    for (const rule of Object.values(ORG_STATUS_RULES)) {
      if (rule.write) expect(rule.read).toBe(true);
      if (rule.lookup || rule.photoByPhone) expect(rule.write).toBe(true);
      // Принимать оплаты — только тому, кто видит данные (D-076: приостановленный принимает).
      if (rule.paymentsRecord) expect(rule.read).toBe(true);

      if (rule.passportReveal) expect(rule.read).toBe(true);
    }
    expect(orgCan("blocked", "read")).toBe(false);
    expect(orgCan(undefined, "read")).toBe(false);
  });
});

describe("покупатель (E1.6)", () => {
  it("рассрочки смотрит и об оплате сообщает покупатель; поручитель — пока нет", () => {
    expect(canClient("buyer", "client.contracts.view")).toBe(true);
    expect(canClient("buyer", "client.paymentClaim.create")).toBe(true);
    expect(canClient("guarantor", "client.paymentClaim.create")).toBe(false);
    expect(canClient(null, "client.contracts.view")).toBe(false);
  });
});

describe("слова", () => {
  it("ловит запрещённые слова в любом падеже и не ловит похожие", () => {
    expect(findForbiddenWords("без процентов и переплаты, не кредит")).toHaveLength(3);
    expect(findForbiddenWords("доставка, узнаём, пенал, оставка")).toEqual([]);
  });
});

it("правила для базы — обычный JSON", () => {
  expect(JSON.parse(JSON.stringify(sqlRules()))).toEqual(sqlRules());
});
