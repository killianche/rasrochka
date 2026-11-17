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

const TODAY = "2026-11-16";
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
  nextDueDate: "2026-12-06",
  dueNowKop: 0,
  todayKop: 0,
  after: { date: "2026-12-06", kop: 1_500_000 },
  paymentsTotal: 6,
  paymentsLeft: 4,
  paymentsLate: 0,
};
const row = (patch: Partial<typeof listItem> & { imported?: boolean } = {}, withClient = true) =>
  storeContractRow({ ...listItem, ...patch }, { withClient, today: TODAY });

describe("storeContractRow", () => {
  it("действующий: имя без отчества, товар, остаток справа", () => {
    const r = row();
    expect(r).toMatchObject({
      active: true,
      overdue: false,
      thumbDanger: false,
      title: "Евлоев Ахмед",
      goods: { name: "Холодильник", count: 2 },
      amountMute: false,
      fact: null,
    });
    expect(n(r.amount)).toBe(rub(6_000_000));
    expect(r.amountLabel).toBe("осталось");
  });

  it("перенесённая из тетради — метка «Из тетради» с подсказкой; обычная — без метки", () => {
    expect(row().tag).toBeNull();
    expect(row({ imported: true }).tag).toEqual({
      label: "Из тетради",
      hint: "Перенесена из тетради — в историю и рейтинг не идёт",
    });
  });

  it("в карточке покупателя: заголовок — товар, под ним — номер договора", () => {
    const r = row({}, false);
    expect(r.title).toBe("Холодильник");
    expect(r.goods).toEqual({ name: "Р-12", count: 2 });
    expect(row({ goods: null } as never, false)).toMatchObject({ title: "Р-12", goods: null });
  });

  // Владелец 16.11.2026: «был 16 нояб. / срок 6 нояб.» непонятно — вместо шкалы времени
  // состояние ближайшего платежа (разбор финансиста) и отрезки по платежам.
  it("обычный срок: «Платёж 6 дек.» и сумма платежа, тихо", () => {
    const s = row().state;
    expect(s).toMatchObject({ kind: "next", tone: "mute", severe: false });
    expect(n(s?.label)).toBe("Платёж 6 дек.");
    expect(n(s?.amount)).toBe(rub(1_500_000));
  });

  it("срок через 1–3 дня: «Завтра», «Через 3 дня»", () => {
    expect(row({ after: { date: "2026-11-17", kop: 100 } }).state).toMatchObject({
      kind: "soon",
      label: "Завтра",
      tone: "ink",
    });
    expect(row({ after: { date: "2026-11-19", kop: 100 } }).state?.label).toBe("Через 3 дня");
    expect(row({ after: { date: "2026-11-20", kop: 100 } }).state?.kind).toBe("next");
  });

  it("сегодня: «Сегодня» и сегодняшняя сумма, латунью", () => {
    const s = row({ nextDueDate: TODAY, dueNowKop: 500_000, todayKop: 500_000 }).state;
    expect(s).toMatchObject({ kind: "today", label: "Сегодня", tone: "warning" });
    expect(n(s?.amount)).toBe(rub(500_000));
  });

  it("льготные дни: срок прошёл, просрочки ещё нет — «Ждём с …»", () => {
    const s = row({ nextDueDate: "2026-11-14", dueNowKop: 500_000, todayKop: 0 }).state;
    expect(s).toMatchObject({ kind: "grace", tone: "warning" });
    expect(n(s?.label)).toBe("Ждём с 14 нояб.");
  });

  it("просрочка: дни и сумма красным; больше месяца — плашкой; плитка красная", () => {
    const r = row({ overdueKop: 600_000, overdueDays: 10, nextDueDate: "2026-11-06" });
    expect(r.thumbDanger).toBe(true);
    expect(r.state).toMatchObject({ kind: "late", label: "Просрочка 10 дн.", tone: "danger" });
    expect(r.state?.severe).toBe(false);
    expect(n(r.state?.amount)).toBe(rub(600_000));
    expect(row({ overdueKop: 600_000, overdueDays: 31 }).state?.severe).toBe(true);
    expect(row({ overdueKop: 600_000, overdueDays: 30 }).state?.severe).toBe(false);
  });

  it("первый платёж ещё впереди: «Первый платёж …»; из тетради — обычный", () => {
    expect(row({ paymentsLeft: 6 }).state?.kind).toBe("first");
    expect(n(row({ paymentsLeft: 6 }).state?.label)).toBe("Первый платёж 6 дек.");
    expect(row({ paymentsLeft: 6, imported: true }).state?.kind).toBe("next");
  });

  it("отрезки: оплачено, просрочено, текущий; подпись «оплачено N из M»", () => {
    expect(row().segments).toMatchObject({ total: 6, paid: 2, late: 0, current: false });
    expect(row().segments?.caption).toBe("оплачено 2 из 6");
    const late = row({ overdueKop: 1, overdueDays: 5, paymentsLate: 2, dueNowKop: 3 }).segments;
    expect(late).toMatchObject({ paid: 2, late: 2, current: true });
    expect(late?.spoken).toBe("Оплачено 2 платежа из 6, просрочено 2 платежа");
    // Красные отрезки подписаны: «оплачено 0 из 6» без них непонятно (владелец 17.11.2026).
    expect(late?.lateNote).toBe("просрочено 2");
    expect(row().segments?.lateNote).toBeNull();
    // Просроченных не больше, чем незакрытых.
    expect(row({ paymentsLate: 9 }).segments?.late).toBe(4);
  });

  it("из тетради — «осталось N платежей», а не «оплачено 0 из N»", () => {
    expect(row({ imported: true, paymentsLeft: 6 }).segments?.caption).toBe("осталось 6 платежей");
  });

  it("не действующий: «итого», сумма тише, статус фактом, без состояния", () => {
    const r = row({ status: "completed", paymentsLeft: 0 });
    expect(n(r.amount)).toBe(rub(10_000_000));
    expect(r.amountLabel).toBe("итого");
    expect(r.amountMute).toBe(true);
    expect(r.fact).toEqual({ kind: "status", label: "Погашен", tone: "good", icon: "badge-check" });
    expect(r.state).toBeNull();
    expect(r.segments).toMatchObject({ paid: 6, total: 6, late: 0 });
    // Возврат и отмена — без отрезков, плитка не красная.
    const back = row({ status: "returned", overdueKop: 700_000 });
    expect(back.segments).toBeNull();
    expect(back.thumbDanger).toBe(false);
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
