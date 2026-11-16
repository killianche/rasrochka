// Статус договора и строка рассрочки: в кабинете (список «Рассрочки», карточка
// клиента) и у покупателя («Мои рассрочки», «Закрытые») — что показать.
import { formatRub } from "@rasrochka/core";
import { describe, expect, it } from "vitest";
import { buyerContractRow, contractStatusView, storeContractRow } from "./contract-row";

const n = (s: string | null | undefined) => (s ?? "").replace(/[  ]/g, " ");
const rub = (kop: number) => n(formatRub(BigInt(kop)));

describe("contractStatusView", () => {
  it("слово, тон и значок — из каталога и таблицы статусов", () => {
    expect(contractStatusView("completed")).toEqual({
      label: "Погашен",
      tone: "good",
      fact: "good",
      icon: "badge-check",
    });
    expect(contractStatusView("returned").fact).toBe("mute");
  });

  it("покупателю, если подтвердил он, — «ждём магазин»; магазину — как есть", () => {
    const awaiting = contractStatusView("awaiting_signature");
    expect(
      contractStatusView("awaiting_signature", { audience: "buyer", awaitsMe: false }).label,
    ).not.toBe(awaiting.label);
    expect(
      contractStatusView("awaiting_signature", { audience: "buyer", awaitsMe: true }).label,
    ).toBe(awaiting.label);
  });
});

const listItem = {
  id: "c1",
  number: "Р-12",
  status: "active",
  totalKop: 10_000_000,
  downKop: 1_000_000,
  waivedKop: 0,
  remainingKop: 6_000_000,
  overdueKop: 0,
  overdueDays: 0,
  client: { lastName: "Евлоев", firstName: "Ахмед" },
  goods: { name: "Холодильник", count: 2 },
};

describe("storeContractRow", () => {
  it("действующий: имя без отчества, товар, остаток, доля оплаты графика без взноса", () => {
    const r = storeContractRow(listItem, { withClient: true });
    expect(r).toMatchObject({
      active: true,
      overdue: false,
      thumbDanger: false,
      title: "Евлоев Ахмед",
      goods: { name: "Холодильник", count: 2 },
      pct: 33,
      amountMute: false,
      fact: null,
    });
    expect(n(r.amount)).toBe(rub(6_000_000));
    expect(r.amountLabel).toBe("осталось");
    expect(n(r.paidSpoken)).toContain(rub(3_000_000));
  });

  it("перенесённая из тетради — метка «Из тетради» с подсказкой; обычная — без метки", () => {
    expect(storeContractRow(listItem, { withClient: true }).tag).toBeNull();
    expect(storeContractRow({ ...listItem, imported: true }, { withClient: true }).tag).toEqual({
      label: "Из тетради",
      hint: "Перенесена из тетради — в историю и рейтинг не идёт",
    });
  });

  it("в карточке покупателя: заголовок — товар, под ним — номер договора", () => {
    const r = storeContractRow(listItem, { withClient: false });
    expect(r.title).toBe("Холодильник");
    expect(r.goods).toEqual({ name: "Р-12", count: 2 });
    expect(storeContractRow({ ...listItem, goods: null }, { withClient: false })).toMatchObject({
      title: "Р-12",
      goods: null,
    });
  });

  it("просрочка — фактом с суммой, днями для диктора; плитка красная только у действующего", () => {
    const r = storeContractRow(
      { ...listItem, overdueKop: 700_000, overdueDays: 3 },
      { withClient: true },
    );
    expect(r.thumbDanger).toBe(true);
    expect(r.fact?.kind).toBe("overdue");
    expect(n(r.fact?.label)).toBe(`Просрочка ${rub(700_000)}`);
    const closed = storeContractRow(
      { ...listItem, status: "returned", overdueKop: 700_000 },
      { withClient: true },
    );
    expect(closed.thumbDanger).toBe(false);
    expect(closed.fact?.kind).toBe("overdue");
  });

  it("не действующий: «итого», сумма тише, статус фактом", () => {
    const r = storeContractRow({ ...listItem, status: "completed" }, { withClient: true });
    expect(n(r.amount)).toBe(rub(10_000_000));
    expect(r.amountLabel).toBe("итого");
    expect(r.amountMute).toBe(true);
    expect(r.fact).toEqual({ kind: "status", label: "Погашен", tone: "good", icon: "badge-check" });
  });
});

const myRow = {
  status: "active",
  awaitsMe: false,
  title: "Телевизор",
  number: "Р-7",
  store: { name: "Электроника" },
  paidKop: 200,
  waivedKop: 50,
  downPaidKop: 100,
  installmentsTotalKop: 1_000,
  installmentsPaid: 1,
  installmentsCount: 4,
  remainingKop: 750,
  overdueKop: 0,
  overdueDays: 0,
  nextDueDate: "2026-12-05",
  nextDueKop: 250,
};

describe("buyerContractRow", () => {
  it("действующий: полоса со взносом, следующий платёж датой и сроком, без пилюли", () => {
    const r = buyerContractRow(myRow, "2026-12-03");
    expect(r.title).toBe("Телевизор");
    expect(r.store).toBe("Электроника");
    expect(r.status).toBeNull();
    expect(r.progress).toEqual({
      paidKop: 250n,
      downKop: 100n,
      totalKop: 1_100n,
      paidCount: 1,
      totalCount: 4,
      remainingKop: 750n,
    });
    expect(r.next).toMatchObject({ amountKop: 250n, due: { kind: "soon", days: 2 } });
    expect(n(r.next?.date)).toBe("5 декабря");
    expect(r.overdue).toBeNull();
  });

  it("просрочка — только у действующего; без названия — номер", () => {
    const late = buyerContractRow({ ...myRow, overdueKop: 250, overdueDays: 4 }, "2026-12-03");
    expect(late.overdue).toEqual({ amountKop: 250n, due: { kind: "overdue", days: 4 } });
    expect(buyerContractRow({ ...myRow, title: null }, "2026-12-03").title).toBe("Р-7");
  });

  it("ждёт подтверждения — пилюлей, без полосы и срока; закрытый — с полосой; отменённый — без", () => {
    const waiting = buyerContractRow(
      { ...myRow, status: "awaiting_signature", awaitsMe: true },
      "2026-12-03",
    );
    expect(waiting).toMatchObject({ progress: null, next: null, overdue: null });
    expect(waiting.status?.label).toBe("Ждёт подтверждения");
    expect(
      buyerContractRow({ ...myRow, status: "completed" }, "2026-12-03").progress,
    ).not.toBeNull();
    expect(buyerContractRow({ ...myRow, status: "cancelled" }, "2026-12-03").progress).toBeNull();
  });
});
