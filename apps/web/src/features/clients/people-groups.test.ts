import { describe, expect, it } from "vitest";
import type { ContractListItem } from "@/api/adapter";
import { peopleBoard } from "./people-groups";

const TODAY = "2026-11-15";
let n = 0;

function row(person: string, over: Partial<ContractListItem> = {}): ContractListItem {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    number: `А-${String(n).padStart(6, "0")}`,
    status: "active",
    client: {
      id: person,
      lastName: person,
      firstName: "Имя",
      middleName: null,
      phone: null,
      mark: { letter: "A", reasons: [], stop: null },
    },
    totalKop: 144_000_00,
    downKop: 0,
    remainingKop: 84_000_00,
    waivedKop: 0,
    termMonths: 12,
    nextDueDate: "2026-12-15",
    overdueKop: 0,
    createdAt: "2026-01-10T10:00:00.000Z",
    overdueDays: 0,
    nextDueKop: 12_000_00,
    sellerId: null,
    sellerName: null,
    goods: { name: "Холодильник", count: 1, section: "appliances" },
    lastPaidOn: "2026-11-10",
    imported: false,
    paymentsTotal: 12,
    paymentsLeft: 7,
    onTime: { kept: 5, due: 5 },
    ...over,
  } as ContractListItem;
}

describe("«Покупатели» стопками: каждый человек ровно в одной стопке", () => {
  const items = [
    // Два договора: один в просрочке, другой ждёт подписи — только «Просрочено».
    row("Евлоева", { overdueKop: 15_000_00, overdueDays: 40 }),
    row("Евлоева", { status: "awaiting_signature", downKop: 5_000_00 }),
    row("Плиева", { overdueKop: 2_200_00, overdueDays: 10 }),
    row("Газиков", {
      status: "awaiting_signature",
      downKop: 8_000_00,
      createdAt: "2026-11-14T09:00:00.000Z",
    }),
    row("Галаев", { nextDueDate: TODAY, paymentsLeft: 2 }),
    row("Котиев"),
    row("Котиев", { nextDueDate: "2026-12-15", nextDueKop: 3_000_00, paymentsLeft: 1 }),
    row("Мальсагов", { status: "completed", remainingKop: 0 }),
    // Закрыл один, другой в графике — не в «Закрыли все».
    row("Галаев", { status: "completed", remainingKop: 0 }),
  ];
  const b = peopleBoard(items, TODAY);

  it("группы не пересекаются и покрывают всех с открытыми договорами", () => {
    const ids = [...b.late, ...b.pending, ...b.schedule].map((p) => p.personId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(["Галаев", "Газиков", "Евлоева", "Котиев", "Плиева"].sort());
    expect(b.people).toBe(5);
  });

  it("просрочка важнее подписи; свежая просрочка сверху, давняя внизу", () => {
    expect(b.late.map((p) => p.personId)).toEqual(["Плиева", "Евлоева"]);
    expect(b.late[1]?.overdueKop).toBe(15_000_00);
    expect(b.pending.map((p) => p.personId)).toEqual(["Газиков"]);
    expect(b.pending[0]?.downKop).toBe(8_000_00);
  });

  it("«В графике»: ближайший срок — Σ платежей этого дня, остаток — по всем договорам", () => {
    expect(b.schedule.map((p) => p.personId)).toEqual(["Галаев", "Котиев"]);
    const k = b.schedule[1];
    expect(k?.next).toEqual({ date: "2026-12-15", kop: 15_000_00 });
    expect(k?.remainingKop).toBe(168_000_00);
    expect(k?.onTime).toEqual({ kept: 10, due: 10 });
  });

  it("чип «Сегодня», «Скоро закроют» и «Закрыли все договоры»", () => {
    expect(b.today.map((p) => p.personId)).toEqual(["Галаев"]);
    expect(b.soon.map((p) => p.personId)).toEqual(["Галаев"]);
    expect(b.closed.map((p) => p.personId)).toEqual(["Мальсагов"]);
  });

  it("«Должны магазину» — Σ остатка договоров в графике, без ждущих подписи", () => {
    expect(b.owedKop).toBe(84_000_00 * 5);
  });
});
