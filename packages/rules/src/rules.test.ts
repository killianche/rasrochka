import { describe, expect, it } from "vitest";
import {
  addDays,
  BUSINESS_TIME,
  businessDay,
  businessToday,
  CASH,
  COLLECTION_PRIORITIES,
  COLLECTIONS,
  CONTRACT_OPERATIONS,
  CONTRACTS,
  canClient,
  cancelDeadline,
  canOrg,
  canPlatform,
  collectionOrder,
  daysBetween,
  defaultFirstDue,
  dueState,
  findForbiddenWords,
  firstDueValid,
  HISTORY,
  OPERATION_ACTION,
  OPERATION_REASONS,
  ORG_ACTION_NEEDS,
  ORG_ACTIONS,
  ORG_ROLES,
  ORG_STATUS_RULES,
  orgCan,
  PLATFORM_ACTIONS,
  PLATFORM_ROLES,
  reasonNeedsText,
  sqlRules,
  statusesWith,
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
  it("рассрочки смотрит покупатель; поручитель — пока нет", () => {
    expect(canClient("buyer", "client.contracts.view")).toBe(true);
    expect(canClient("guarantor", "client.contracts.view")).toBe(false);
    expect(canClient(null, "client.contracts.view")).toBe(false);
  });

  it("срок глазами покупателя: просрочку решает база, прошедший срок без неё — «late»", () => {
    const today = "2026-11-11";
    expect(dueState("2026-11-01", today, 3)).toEqual({ kind: "overdue", days: 3 });
    expect(dueState("2026-11-09", today)).toEqual({ kind: "late", days: 2 });
    expect(dueState("2026-11-11", today)).toEqual({ kind: "today", days: 0 });
    expect(dueState("2026-11-14", today)).toEqual({ kind: "soon", days: 3 });
    expect(dueState("2026-11-15", today, null)).toEqual({ kind: "later", days: 4 });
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

describe("бизнес-время (04 §10)", () => {
  it("23:30 и 00:30 по Москве — разные бизнес-дни, сервер в любом поясе", () => {
    expect(businessToday(new Date("2026-11-04T20:30:00Z"))).toBe("2026-11-04");
    expect(businessToday(new Date("2026-11-04T21:30:00Z"))).toBe("2026-11-05");
    expect(businessDay("2026-11-30T20:59:59Z")).toBe("2026-11-30");
    expect(businessDay("2026-11-30T21:00:00Z")).toBe("2026-12-01");
    expect(businessDay("2028-02-28T21:00:00Z")).toBe("2028-02-29");
    expect(businessDay("2026-12-31T21:00:00Z")).toBe("2027-01-01");
  });

  it("сложение дней: 29 февраля, конец года", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2028-02-01", "2028-03-01")).toBe(29);
  });

  it("первый платёж по умолчанию: 29, 30, 31 и 29 февраля → 28-е следующего месяца", () => {
    expect(defaultFirstDue("2027-01-31")).toBe("2027-02-28");
    expect(defaultFirstDue("2027-01-29")).toBe("2027-02-28");
    expect(defaultFirstDue("2026-10-30")).toBe("2026-11-28");
    expect(defaultFirstDue("2026-12-31")).toBe("2027-01-28");
    expect(defaultFirstDue("2028-02-29")).toBe("2028-03-28");
    expect(defaultFirstDue("2026-11-05")).toBe("2026-12-05");
  });

  it("по умолчанию — всегда допустимая дата: каждый день 2024–2028", () => {
    for (let day = "2024-01-01"; day <= "2028-12-31"; day = addDays(day, 1)) {
      expect(firstDueValid(defaultFirstDue(day), day), day).toBe(true);
    }
  });

  it("дата первого платежа: не сегодня, не дальше 60 дней, число ≤ 28", () => {
    expect(firstDueValid("2026-11-05", "2026-11-05")).toBe(false);
    expect(firstDueValid("2026-11-06", "2026-11-05")).toBe(true);
    expect(firstDueValid("2027-01-04", "2026-11-05")).toBe(true);
    expect(firstDueValid("2027-01-05", "2026-11-05")).toBe(false);
    expect(firstDueValid("2026-11-29", "2026-11-05")).toBe(false);
    expect(firstDueValid("2026-11-xx", "2026-11-05")).toBe(false);
  });

  it("пояс уходит в базу вместе с правилами", () => {
    expect((sqlRules().businessTime as { timeZone: string }).timeZone).toBe(BUSINESS_TIME.timeZone);
  });
});

describe("операции над договором (D-083)", () => {
  it("срок отмены — начало + cancelHours, без пояса", () => {
    expect(cancelDeadline("2026-11-04T21:05:00.000Z", CONTRACTS.cancelHours)).toBe(
      "2026-11-05T21:05:00.000Z",
    );
  });

  it("каждой операции — действие из ORG_ACTIONS и причины с «другое»", () => {
    for (const op of CONTRACT_OPERATIONS) {
      expect(ORG_ACTIONS[OPERATION_ACTION[op]]).toBeDefined();
      expect(OPERATION_REASONS[op]).toContain("other");
      expect(reasonNeedsText("other")).toBe(true);
    }
  });
});

describe("«С кого начинать» (E1.9б)", () => {
  const rows = [
    { number: "А-1", overdueKop: 1_000_000, overdueDays: 3 },
    { number: "А-2", overdueKop: 200_000, overdueDays: 90 },
    { number: "А-3", overdueKop: 500_000, overdueDays: 10 },
  ];
  it("сумма × дни: 180 000 > 50 000 > 30 000", () => {
    expect(collectionOrder(rows).map((r) => r.number)).toEqual(["А-2", "А-3", "А-1"]);
  });
  it("переключатели: только дни, только сумма", () => {
    expect(collectionOrder(rows, "days").map((r) => r.number)).toEqual(["А-2", "А-3", "А-1"]);
    expect(collectionOrder(rows, "amount").map((r) => r.number)).toEqual(["А-1", "А-3", "А-2"]);
  });
  it("равные — дольше просрочка, затем номер", () => {
    const same = [
      { number: "Б", overdueKop: 100, overdueDays: 10 },
      { number: "А", overdueKop: 100, overdueDays: 10 },
      { number: "В", overdueKop: 200, overdueDays: 5 },
    ];
    expect(collectionOrder(same).map((r) => r.number)).toEqual(["А", "Б", "В"]);
    expect(COLLECTION_PRIORITIES).toContain(COLLECTIONS.priority);
  });
});

describe("выгрузка для бухгалтера (цикл 11)", () => {
  it("cash.export — ровно те роли, что видят кассу всех (CASH.allStaffRoles)", () => {
    expect([...ORG_ACTIONS["cash.export"]].sort()).toEqual([...CASH.allStaffRoles].sort());
  });
});

describe("необычная сумма приёма (цикл 13)", () => {
  it("ошибка на порядок — спросить; два платежа сразу — нет; нечего платить — нет", async () => {
    const { unusualPaymentTimes } = await import("./payments");
    expect(unusualPaymentTimes(7_100_000, 710_000)).toBe(10);
    expect(unusualPaymentTimes(1_420_000, 710_000)).toBe(null);
    expect(unusualPaymentTimes(2_130_000, 710_000)).toBe(null);
    expect(unusualPaymentTimes(2_130_001, 710_000)).toBe(3);
    expect(unusualPaymentTimes(5_000_000, 0)).toBe(null);
  });
});

describe("сверка часов (цикл 13)", () => {
  it("больше 5 минут в любую сторону — предупредить", async () => {
    const { clockSkewTooBig } = await import("./offline");
    expect(clockSkewTooBig(4 * 60_000)).toBe(false);
    expect(clockSkewTooBig(-6 * 60_000)).toBe(true);
  });
});

describe("история клиента с согласия (E2.1, D-116)", () => {
  it("запрашивает только работающий магазин, владелец и продавец", () => {
    expect(statusesWith("history")).toEqual(["active"]);
    expect(ORG_ACTIONS["clients.history"]).toEqual(["owner", "manager"]);
    expect(ORG_ACTION_NEEDS["clients.history"]).toBe("history");
  });
  it("числа — целые и уходят в базу", () => {
    for (const v of Object.values(HISTORY)) expect(Number.isInteger(v) && v > 0).toBe(true);
    expect(sqlRules().history).toEqual(HISTORY);
  });
});

describe("рейтинг на платформе (E2.2, D-117)", () => {
  it("версия 4 (E2.3: «злостная» и отзывы), числа целые и уходят в базу", async () => {
    const { RATING, RATING_TIERS } = await import("./rating");
    expect(RATING.formulaVersion).toBe(4);
    for (const v of Object.values(RATING)) expect(Number.isInteger(v) && v > 0).toBe(true);
    expect(sqlRules().rating).toEqual(RATING);
    expect(RATING_TIERS[0]).toBe("new");
  });
});

describe("отзывы (E2.3, D-118)", () => {
  it("метки сторон не пересекаются, хорошие и плохие — разные; правила уходят в базу", async () => {
    const { REVIEW_TAGS, REVIEWS } = await import("./reviews");
    for (const side of Object.values(REVIEW_TAGS)) {
      const all = [...side.good, ...side.bad];
      expect(new Set(all).size).toBe(all.length);
    }
    const a: string[] = [...REVIEW_TAGS.org_to_person.good, ...REVIEW_TAGS.org_to_person.bad];
    const b: string[] = [...REVIEW_TAGS.person_to_org.good, ...REVIEW_TAGS.person_to_org.bad];
    expect(a.filter((x) => b.includes(x))).toEqual([]);
    expect(sqlRules().reviews).toEqual({ ...REVIEWS, tags: REVIEW_TAGS });
  });

  it("негатив — 1–2 звезды или плохая метка (D-047)", async () => {
    const { reviewIsNegative } = await import("./reviews");
    expect(reviewIsNegative("org_to_person", 2, [])).toBe(true);
    expect(reviewIsNegative("org_to_person", 3, [])).toBe(false);
    expect(reviewIsNegative("org_to_person", 5, ["late"])).toBe(true);
    expect(reviewIsNegative("org_to_person", 5, ["onTime"])).toBe(false);
    expect(reviewIsNegative("person_to_org", 4, ["rude"])).toBe(true);
  });

  it("текст без телефонов, почты и ссылок (D-049)", async () => {
    const { reviewTextOk } = await import("./reviews");
    expect(reviewTextOk("Платил вовремя, спасибо")).toBe(true);
    expect(reviewTextOk("Взял 2 стула и 1 стол за 12 000")).toBe(true);
    expect(reviewTextOk("звоните +7 (928) 123-45-67")).toBe(false);
    expect(reviewTextOk("89281234567")).toBe(false);
    expect(reviewTextOk("пишите adam@mail.ru")).toBe(false);
    expect(reviewTextOk("смотрите https://example.ru")).toBe(false);
    expect(reviewTextOk("WWW.example.ru")).toBe(false);
  });

  it("права: пишут владелец и продавец, оспаривает владелец, кассир не видит; модерирует админка", () => {
    expect(ORG_ACTIONS["reviews.view"]).toEqual(["owner", "manager", "viewer"]);
    expect(ORG_ACTIONS["reviews.write"]).toEqual(["owner", "manager"]);
    expect(ORG_ACTIONS["reviews.dispute"]).toEqual(["owner"]);
    expect(ORG_ACTION_NEEDS["reviews.write"]).toBe("write");
    expect(PLATFORM_ACTIONS["reviews.moderate"]).toEqual(["superadmin", "moderator"]);
  });
});
