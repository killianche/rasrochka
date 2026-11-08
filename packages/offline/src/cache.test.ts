import { OFFLINE } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import {
  type CacheStorage,
  clearDeviceCache,
  contractsForDevice,
  createDeviceCache,
  searchContracts,
  todayForDevice,
} from "./cache";

const mem = (): CacheStorage & { keys: () => string[] } => {
  const m = new Map<string, string>();
  return {
    get: async (k) => m.get(k) ?? null,
    set: async (k, v) => void m.set(k, v),
    remove: async (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
};

const row = {
  contractId: "c1",
  number: "А-000008",
  client: {
    lastName: "Евлоева",
    firstName: "Зарема",
    phone: "+79380000102",
    mark: { letter: "B", stop: false, reasons: ["просрочка 37 дн."] },
    passport: { series: "2600", number: "123456" },
  },
  dueKop: 1_500_000,
  dueDate: "2026-11-01",
  overdueKop: 1_500_000,
  overdueDays: 37,
  remainingKop: 5_041_400,
  hardshipOpen: true,
};

describe("кэш на телефоне", () => {
  it("«Сегодня» — только нужные поля: паспорта и причин буквы нет", () => {
    const d = todayForDevice({
      date: "2026-11-08",
      overdue: [row],
      dueToday: [],
      total: { amountKop: 1, count: 1 },
    });
    const json = JSON.stringify(d);
    expect(json).not.toContain("passport");
    expect(json).not.toContain("123456");
    expect(json).not.toContain("просрочка 37");
    expect(json).not.toContain("hardshipOpen");
    expect(d.overdue[0]?.client).toEqual({
      lastName: "Евлоева",
      firstName: "Зарема",
      phone: "+79380000102",
      mark: { letter: "B", stop: false },
    });
  });

  it("поиск: телефона — только 4 последние цифры", () => {
    const list = contractsForDevice([
      {
        id: "c1",
        number: "А-000008",
        status: "active",
        client: { lastName: "Евлоева", firstName: "Зарема", phone: "+79380000102" },
        remainingKop: 10,
        overdueKop: 0,
        overdueDays: 0,
        nextDueDate: "2026-11-30",
        nextDueKop: 600_000,
      },
      {
        id: "c2",
        number: "А-000009",
        status: "completed",
        client: { lastName: "Х", firstName: "Х" },
        remainingKop: 0,
        overdueKop: 0,
        overdueDays: 0,
        nextDueDate: null,
      },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ phoneTail: "0102", dueKop: 600_000 });
    expect(JSON.stringify(list)).not.toContain("79380000102");
  });

  it("поиск по номеру, фамилии (ё = е, с начала слова) и хвосту телефона", () => {
    const list = contractsForDevice(
      [
        ["c1", "А-000008", "Евлоева", "Зарема", "+79380000102"],
        ["c2", "А-000018", "Ёлкина", "Мадина", "+79380000555"],
        ["c3", "Т-000017", "Аушев", "Мурад", null],
      ].map(([id, number, lastName, firstName, phone]) => ({
        id: id as string,
        number: number as string,
        status: "active",
        client: {
          lastName: lastName as string,
          firstName: firstName as string,
          phone: phone as string | null,
        },
        remainingKop: 1,
        overdueKop: 0,
        overdueDays: 0,
        nextDueDate: null,
      })),
    );
    expect(searchContracts(list, "8").map((c) => c.id)).toEqual(["c1"]);
    expect(searchContracts(list, "18").map((c) => c.id)).toEqual(["c2"]);
    expect(searchContracts(list, "000008").map((c) => c.id)).toEqual(["c1"]);
    expect(searchContracts(list, "елк").map((c) => c.id)).toEqual(["c2"]);
    expect(searchContracts(list, "евл зар").map((c) => c.id)).toEqual(["c1"]);
    expect(searchContracts(list, "0555").map((c) => c.id)).toEqual(["c2"]);
    expect(searchContracts(list, "т-000017").map((c) => c.id)).toEqual(["c3"]);
    expect(searchContracts(list, "").length).toBe(3);
  });

  it("свой ключ у человека и магазина; старше срока — нет; выход стирает всё", async () => {
    let t = 1_000_000;
    const storage = mem();
    const a = createDeviceCache(storage, { userId: "u1", orgId: "o1" }, () => t);
    const b = createDeviceCache(storage, { userId: "u1", orgId: "o2" }, () => t);
    await a.save("today", { x: 1 });
    expect(await b.load("today")).toBeNull();
    expect(await a.load("today")).toEqual({ data: { x: 1 }, savedAt: 1_000_000 });
    t += OFFLINE.cacheMaxAgeHours * 3_600_000 + 1;
    expect(await a.load("today")).toBeNull();
    await a.save("today", { x: 2 });
    await b.save("contracts", [1]);
    await clearDeviceCache(storage);
    expect(storage.keys()).toEqual([]);
  });
});

describe("uuid", () => {
  it("v4 и без crypto.randomUUID", async () => {
    const { uuid } = await import("./uuid");
    const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(uuid()).toMatch(re);
    const saved = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    try {
      expect(uuid()).toMatch(re);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: saved, configurable: true });
    }
  });
});
