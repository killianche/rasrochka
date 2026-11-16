// Перенос клиентов и рассрочек из тетради (E2.5, D-121) без базы: значения
// ячеек, колонки, план строк (график, оплаты, дубли, ключ повтора).
import { allocate, remainingOf, schedule, split } from "@rasrochka/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Cell } from "../catalog-import/sheet";
import { fieldFor, guessColumns, needsMapping } from "./columns";
import { applyKnown, type Known, type PlannedRow, planRows } from "./plan";
import { sampleRows } from "./sample";
import {
  normName,
  parseDate,
  parseMoney,
  parsePassport,
  parsePhone,
  parseTerm,
  splitFullName,
} from "./values";

const text = (value: string): Cell => ({ text: value, num: null, error: false });
const num = (value: number, shown = String(value)): Cell => ({
  text: shown,
  num: value,
  error: false,
});
const ok = <T>(p: { ok: true; value: T } | { ok: false; text: string }): T => {
  if (!p.ok) throw new Error(p.text);
  return p.value;
};

describe("телефон", () => {
  it("любая запись мобильного → +79XXXXXXXXX", () => {
    for (const v of ["8 928 123-45-67", "+7 (928) 123 45 67", "9281234567", "79281234567"]) {
      expect(ok(parsePhone(text(v)))).toBe("+79281234567");
    }
    expect(ok(parsePhone(num(89281234567)))).toBe("+79281234567");
  });
  it("не мобильный или пусто — ошибка", () => {
    expect(parsePhone(text("")).ok).toBe(false);
    expect(parsePhone(text("8 8732 22-33-44")).ok).toBe(false);
    expect(parsePhone(text("+1 928 123 45 67")).ok).toBe(false);
  });
  it("property: 10 цифр с 9 в любом оформлении → тот же номер", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^9\d{9}$/), fc.constantFrom("8", "+7", "7", ""), (n, p) => {
        const shown = `${p} (${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8)}`;
        expect(ok(parsePhone(text(shown)))).toBe(`+7${n}`);
      }),
    );
  });
});

describe("дата", () => {
  it("дд.мм.гггг, дд.мм.гг, гггг-мм-дд, дата Excel", () => {
    expect(ok(parseDate(text("05.09.2026")))).toBe("2026-09-05");
    expect(ok(parseDate(text("5.9.26")))).toBe("2026-09-05");
    expect(ok(parseDate(text("14.03.90")))).toBe("1990-03-14");
    expect(ok(parseDate(text("2026-09-05")))).toBe("2026-09-05");
    // 46270 — 05.09.2026 в Excel; SheetJS показывает его как «9/5/26».
    expect(ok(parseDate(num(46270, "9/5/26")))).toBe("2026-09-05");
    expect(ok(parseDate(text("")))).toBeNull();
  });
  it("нет такого дня или мусор — ошибка", () => {
    expect(parseDate(text("31.02.2026")).ok).toBe(false);
    expect(parseDate(text("вчера")).ok).toBe(false);
    expect(parseDate(num(12.5)).ok).toBe(false);
  });
  it("property: любая настоящая дата в дд.мм.гггг читается обратно", () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date("1950-01-01"), max: new Date("2049-12-31"), noInvalidDate: true }),
        (d) => {
          const iso = d.toISOString().slice(0, 10);
          const [y, m, day] = iso.split("-");
          expect(ok(parseDate(text(`${day}.${m}.${y}`)))).toBe(iso);
        },
      ),
    );
  });
});

describe("деньги — целые копейки", () => {
  it("рубли с пробелами, запятой, ₽; число Excel", () => {
    expect(ok(parseMoney(text("45 990")))).toBe(4_599_000);
    expect(ok(parseMoney(text("45 990,50 ₽")))).toBe(4_599_050);
    expect(ok(parseMoney(text("45990.5")))).toBe(4_599_050);
    expect(ok(parseMoney(num(12000)))).toBe(1_200_000);
    expect(ok(parseMoney(text("0")))).toBe(0);
    expect(ok(parseMoney(text("")))).toBeNull();
  });
  it("неоднозначно или меньше нуля — ошибка", () => {
    expect(parseMoney(text("45,990")).ok).toBe(false);
    expect(parseMoney(text("-500")).ok).toBe(false);
    expect(parseMoney(num(10.123)).ok).toBe(false);
  });
  it("property: копейки всегда целые и = рубли × 100 + копейки", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 9_999_999 }),
        fc.integer({ min: 0, max: 99 }),
        (r, k) => {
          const v = ok(parseMoney(text(`${r},${String(k).padStart(2, "0")}`)));
          expect(Number.isSafeInteger(v)).toBe(true);
          expect(v).toBe(r * 100 + k);
        },
      ),
    );
  });
});

describe("паспорт, срок, ФИО", () => {
  it("паспорт — 10 цифр в любом виде", () => {
    expect(ok(parsePassport(text("26 15 № 123456")))).toEqual({ series: "2615", number: "123456" });
    expect(ok(parsePassport(num(2615123456)))).toEqual({ series: "2615", number: "123456" });
    expect(ok(parsePassport(text("")))).toBeNull();
    expect(parsePassport(text("2615 12345")).ok).toBe(false);
  });
  it("срок 1–60 месяцев", () => {
    expect(ok(parseTerm(text("6 мес.")))).toBe(6);
    expect(ok(parseTerm(num(12)))).toBe(12);
    expect(parseTerm(text("0")).ok).toBe(false);
    expect(parseTerm(text("61")).ok).toBe(false);
    expect(parseTerm(text("6,5")).ok).toBe(false);
  });
  it("ФИО: фамилия, имя, отчество", () => {
    expect(ok(splitFullName("  Евлоев  Магомед Ахметович "))).toEqual({
      last: "Евлоев",
      first: "Магомед",
      middle: "Ахметович",
    });
    expect(ok(splitFullName("Евлоев Магомед"))).toEqual({
      last: "Евлоев",
      first: "Магомед",
      middle: null,
    });
    expect(splitFullName("Магомед").ok).toBe(false);
  });
  it("фамилия сравнивается как в базе: Ӏ = I = 1 = l, ё = е", () => {
    expect(normName("ГIалгай")).toBe(normName("Гӏалгай"));
    expect(normName("Королёв")).toBe(normName("королев"));
  });
});

describe("колонки", () => {
  it("русские заголовки узнаются", () => {
    expect(fieldFor("ФИО")).toBe("fullName");
    expect(fieldFor("Телефон покупателя")).toBe("phone");
    expect(fieldFor("Сумма в рассрочку, руб.")).toBe("totalPrice");
    expect(fieldFor("Первый взнос")).toBe("down");
    expect(fieldFor("Срок, мес.")).toBe("termMonths");
    expect(fieldFor("Ежемесячный платёж")).toBe("monthly");
    expect(fieldFor("Дата первого платежа")).toBe("firstDue");
    expect(fieldFor("Оплачено")).toBe("paid");
    expect(fieldFor("Остаток долга")).toBe("remaining");
    expect(fieldFor("№ договора")).toBe("number");
    expect(fieldFor("Паспорт")).toBe("passport");
    expect(fieldFor("Цвет")).toBeNull();
  });
  it("строка заголовков под шапкой; каждое поле — одна колонка", () => {
    const rows = [
      [text("Тетрадь рассрочек 2026")],
      [text("ФИО"), text("Телефон"), text("Товар"), text("Телефон")],
      [text("Евлоев Магомед"), text("89281234567"), text("Холодильник"), text("89280000000")],
    ];
    const g = guessColumns(rows);
    expect(g.headerIndex).toBe(1);
    expect(g.fields).toEqual(["fullName", "phone", "product", null]);
    expect(needsMapping(g.fields)).toBe(false);
    expect(needsMapping(["fullName", null])).toBe(true);
    expect(needsMapping(["lastName", "firstName", "phone"])).toBe(false);
  });
});

// ------------------------------------------------------------------ план строк
const HEAD = [
  "fullName",
  "phone",
  "passport",
  "product",
  "cashPrice",
  "totalPrice",
  "down",
  "termMonths",
  "monthly",
  "startDate",
  "firstDue",
  "paid",
  "remaining",
  "lastPaidOn",
  "number",
] as const;
type Row = Partial<Record<(typeof HEAD)[number], string>>;

function plan(rows: Row[], today = "2026-11-13"): PlannedRow[] {
  const cells = [HEAD.map((h) => text(h)), ...rows.map((r) => HEAD.map((h) => text(r[h] ?? "")))];
  return planRows({ rows: cells, headerIndex: 0, fields: [...HEAD], today });
}

const BASE: Row = {
  fullName: "Евлоев Магомед Ахметович",
  phone: "8 928 123-45-67",
  product: "Холодильник Атлант",
  cashPrice: "36000",
  totalPrice: "42000",
  down: "6000",
  termMonths: "6",
  startDate: "05.09.2026",
  firstDue: "05.10.2026",
  paid: "12000",
};
const codes = (r: PlannedRow | undefined) => (r?.issues ?? []).map((i) => i.code);

describe("план строки", () => {
  it("рассрочка: цена, наценка, график ядра, оплата FIFO", () => {
    const [r] = plan([BASE]);
    expect(r?.status).toBe("ready");
    expect(r?.row).toBe(2);
    const c = r?.contract;
    expect(c?.terms).toMatchObject({
      cashPrice: 3_600_000,
      downPayment: 600_000,
      markupAmount: 600_000,
      termMonths: 6,
      paymentDay: 5,
      firstDueDate: "2026-10-05",
      signedOn: "2026-09-05",
    });
    expect(c?.schedule.map((s) => s.amount)).toEqual(Array(6).fill(600_000));
    expect(c?.schedule.map((s) => s.due)).toEqual([
      "2026-10-05",
      "2026-11-05",
      "2026-12-05",
      "2027-01-05",
      "2027-02-05",
      "2027-03-05",
    ]);
    expect(c?.payment).toEqual({
      amount: 1_200_000,
      paidOn: "2026-11-05",
      allocations: [
        { seq: 1, amount: 600_000 },
        { seq: 2, amount: 600_000 },
      ],
    });
    expect(c?.items).toEqual([{ name: "Холодильник Атлант", qty: 1, unitPrice: 3_600_000 }]);
  });

  it("только покупатель — без рассрочки", () => {
    const [r] = plan([{ fullName: "Оздоев Ислам", phone: "9287654321" }]);
    expect(r?.status).toBe("ready");
    expect(r?.contract).toBeNull();
    expect(r?.client).toMatchObject({ last: "Оздоев", first: "Ислам", phone: "+79287654321" });
  });

  it("не хватает полей рассрочки — ошибка с перечнем", () => {
    const [r] = plan([{ fullName: "Оздоев Ислам", phone: "9287654321", product: "Диван" }]);
    expect(r?.status).toBe("error");
    expect(codes(r)).toContain("contractIncomplete");
  });

  it("первый платёж — через месяц от даты договора; 31-е → 28-е с предупреждением", () => {
    const [r] = plan([{ ...BASE, firstDue: "", startDate: "31.08.2026", paid: "" }]);
    expect(r?.status).toBe("ready");
    expect(r?.contract?.terms.firstDueDate).toBe("2026-09-28");
    expect(codes(r)).toContain("dayMoved");
  });

  it("платёж в месяц: последний добирает; не сходится — ошибка", () => {
    const [good] = plan([
      { ...BASE, totalPrice: "42000", down: "6000", termMonths: "7", monthly: "5143", paid: "" },
    ]);
    expect(good?.contract?.schedule.map((s) => s.amount)).toEqual([
      ...Array(6).fill(514_300),
      514_200,
    ]);
    const [bad] = plan([{ ...BASE, monthly: "5000" }]);
    expect(codes(bad)).toContain("monthlyMismatch");
  });

  it("остаток: сверка и расчёт оплаченного", () => {
    const [byRest] = plan([{ ...BASE, paid: "", remaining: "24000" }]);
    expect(byRest?.contract?.payment?.amount).toBe(1_200_000);
    const [bad] = plan([{ ...BASE, remaining: "20000" }]);
    expect(codes(bad)).toContain("remainingMismatch");
  });

  it("оплачено всё — рассрочка закроется; больше — ошибка", () => {
    const [all] = plan([{ ...BASE, paid: "36000" }]);
    expect(all?.contract?.payment?.amount).toBe(3_600_000);
    const [over] = plan([{ ...BASE, paid: "36001" }]);
    expect(codes(over)).toContain("paidTooBig");
  });

  it("даты: договор позже первого платежа, оплата в будущем", () => {
    expect(codes(plan([{ ...BASE, startDate: "06.10.2026" }])[0])).toContain("startAfterFirst");
    expect(codes(plan([{ ...BASE, lastPaidOn: "14.11.2026" }])[0])).toContain("futureDate");
  });

  it("взнос не меньше цены, цена больше суммы, запрещённый товар", () => {
    expect(codes(plan([{ ...BASE, down: "36000" }])[0])).toContain("downTooBig");
    expect(codes(plan([{ ...BASE, cashPrice: "50000" }])[0])).toContain("cashTooBig");
    expect(codes(plan([{ ...BASE, product: "Золото 585 кольцо" }])[0])).toContain("forbiddenGoods");
  });

  it("дубли в файле: телефон у другого человека, паспорт у другого, повтор строки", () => {
    const rows = plan([
      { ...BASE, passport: "2615 123456" },
      { ...BASE, fullName: "Мальсагов Адам", passport: "" },
      { ...BASE, phone: "9280000001", fullName: "Мальсагов Адам", passport: "2615 123456" },
      { ...BASE },
      { ...BASE, product: "Плита", number: "" },
    ]);
    expect(codes(rows[1])).toContain("samePhoneOtherName");
    expect(codes(rows[2])).toContain("samePassportOther");
    expect(codes(rows[3])).toContain("duplicateRow");
    expect(rows[4]?.status).toBe("ready");
  });

  it("ключ повтора: № договора + телефон, иначе содержимое строки", () => {
    const [a, b] = plan([
      { ...BASE, number: "17" },
      { ...BASE, number: "17", phone: "9280000002", fullName: "Мальсагов Адам" },
    ]);
    expect(a?.contract?.ref).not.toBe(b?.contract?.ref);
    const [c] = plan([{ ...BASE, number: "17", paid: "18000" }]);
    expect(c?.contract?.ref).toBe(a?.contract?.ref);
    const [d] = plan([{ ...BASE }]);
    const [e] = plan([{ ...BASE, paid: "18000" }]);
    // Оплачено в ключ не входит: поправили оплату и загрузили снова — не задвоится.
    expect(d?.contract?.ref).toBe(e?.contract?.ref);
  });

  it("свои данные магазина: уже загружена, телефон у другого покупателя", () => {
    const rows = plan([{ ...BASE }, { ...BASE, phone: "9280000003", passport: "2615 999999" }]);
    const known: Known = {
      clients: new Map([
        [
          "+79280000003",
          { lastName: "Костоев", firstName: "Руслан", middleName: null, hasPassport: false },
        ],
      ]),
      refs: new Set([rows[0]?.contract?.ref ?? ""]),
    };
    const after = applyKnown(rows, known);
    expect(after[0]?.status).toBe("existing");
    expect(codes(after[1])).toContain("clientOtherName");
  });

  it("property: график сходится, оплата разнесена ровно, всё в целых копейках", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1_000, max: 500_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 90 }),
        fc.integer({ min: 1, max: 36 }),
        fc.integer({ min: 0, max: 100 }),
        (cashRub, markupRub, downPct, term, paidPct) => {
          const total = cashRub + markupRub;
          const down = Math.floor((cashRub * downPct) / 100);
          const rest = total - down;
          const paid = Math.floor((rest * paidPct) / 100);
          const [r] = plan(
            [
              {
                ...BASE,
                cashPrice: String(cashRub),
                totalPrice: String(total),
                down: String(down),
                termMonths: String(term),
                startDate: "05.01.2024",
                firstDue: "05.02.2024",
                paid: String(paid),
              },
            ],
            "2026-11-13",
          );
          expect(r?.status, JSON.stringify(r?.issues)).toBe("ready");
          const c = r?.contract;
          if (!c) throw new Error("нет рассрочки");
          const sum = c.schedule.reduce((s, x) => s + x.amount, 0);
          expect(sum).toBe(rest * 100);
          expect(c.schedule).toHaveLength(term);
          for (const x of c.schedule)
            expect(Number.isSafeInteger(x.amount) && x.amount > 0).toBe(true);
          const allocated = (c.payment?.allocations ?? []).reduce((s, a) => s + a.amount, 0);
          expect(allocated).toBe(paid * 100);
          expect(c.payment === null).toBe(paid === 0);
          // То же, что ядро: график и разнесение — одни.
          const q = split(BigInt(rest * 100), term, 100n);
          const rows = schedule(
            { termMonths: term, regular: q.regular, last: q.last, remaining: BigInt(rest * 100) },
            "2024-02-05",
          );
          if (paid > 0) {
            const a = allocate(rows, BigInt(paid * 100), "fifo");
            expect(remainingOf(a.rows)).toBe(BigInt((rest - paid) * 100));
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("пример тетради для демо", () => {
  it("узнаётся сам: 5 строк загрузятся (4 с рассрочкой), 2 — с ошибками", () => {
    const today = "2026-11-13";
    const rows = sampleRows(today).map((r) => r.map(text));
    const guess = guessColumns(rows);
    expect(needsMapping(guess.fields)).toBe(false);
    const plan = planRows({ rows, headerIndex: guess.headerIndex, fields: guess.fields, today });
    expect(plan.map((r) => r.status)).toEqual([
      "ready",
      "ready",
      "ready",
      "ready",
      "ready",
      "error",
      "error",
    ]);
    expect(plan.filter((r) => r.contract !== null)).toHaveLength(4);
    // «Остаток» 36 000 при сумме 63 000 и взносе 9 000 — оплачено 18 000.
    expect(plan[1]?.contract?.payment?.amount).toBe(1_800_000);
  });
});

describe("ревью: что база отвергла бы — отсекается на проверке", () => {
  it("первый платёж раньше 2000 года или дальше 400 дней — ошибка строки", () => {
    const today = "2026-11-13";
    const rows = [
      ["ФИО", "Телефон", "Товар", "Сумма в рассрочку", "Срок", "Первый платёж"],
      ["Евлоев Ахмед", "89281234567", "Диван", "30 000", "3", "10.01.2029"],
      ["Евлоев Ахмед", "89281234567", "Шкаф", "30 000", "3", "10.01.1999"],
      ["Евлоев Ахмед", "89281234567", "Стол", "30 000", "3", "10.12.2026"],
    ].map((r) => r.map(text));
    const g = guessColumns(rows);
    const plan = planRows({ rows, headerIndex: g.headerIndex, fields: g.fields, today });
    expect(plan.map((r) => r.status)).toEqual(["error", "error", "ready"]);
    expect(plan[0]?.issues.map((i) => i.code)).toContain("firstDueFar");
  });

  it("тот же номер, та же фамилия, другое имя — другой человек", () => {
    const rows = [
      ["ФИО", "Телефон"],
      ["Евлоев Ахмед", "89281234567"],
      ["Евлоев Магомед", "89281234567"],
      ["Евлоев ахмед", "89281234567"],
    ].map((r) => r.map(text));
    const g = guessColumns(rows);
    const plan = planRows({
      rows,
      headerIndex: g.headerIndex,
      fields: g.fields,
      today: "2026-11-13",
    });
    expect(plan.map((r) => r.status)).toEqual(["ready", "error", "ready"]);
  });
});
