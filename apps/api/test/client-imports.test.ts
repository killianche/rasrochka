// Перенос клиентов и рассрочек из тетради (E2.5, D-121) на живом PostgreSQL 17:
// образец, проверка без записи, загрузка, повтор без задвоения, паспорт — через
// link_client и вопрос человеку (D-119), перенесённые не идут в сводку истории,
// рейтинг, кассу и «собрано» отчётов; право, чужой магазин, одна загрузка.
import { businessToday, CLIENT_IMPORT, CLIENTS, PERSON_LOOKUP } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { App } from "../src/app";
import { sampleBook } from "../src/client-import/sample";
import {
  bearer,
  type CapturedCodes,
  ownerWithStore,
  randomPhone,
  startApp,
} from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;

// Ключи только для теста (синтетика): паспорт клиента шифруется (D-074).
const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 4).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: { ...KEYS, LOG_LEVEL: "error" } }));
  flow = contractFlow(app, codes, t);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

type Store = Awaited<ReturnType<typeof ownerWithStore>>;

async function activeStore(name = "Электроника Назрань"): Promise<Store> {
  const s = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [s.orgId],
  );
  return s;
}

const call = (token: string, method: "GET" | "POST", url: string, payload?: object) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

function book(rows: string[][]): string {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const b = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(b, sheet, "Покупатели");
  return (XLSX.write(b, { type: "buffer", bookType: "xlsx" }) as Buffer).toString("base64");
}

/** Дата «дд.мм.гггг» через k месяцев от сегодня (k < 0 — назад), день `day`. */
function shift(k: number, day: number): string {
  const [y, m] = businessToday().split("-").map(Number) as [number, number];
  const index = m - 1 + k;
  const year = y + Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
}
const todayRu = () => businessToday().split("-").reverse().join(".");

const HEAD = [
  "ФИО",
  "Телефон",
  "Паспорт",
  "Дата рождения",
  "Товар",
  "Цена товара",
  "Сумма в рассрочку",
  "Взнос",
  "Срок",
  "Дата договора",
  "Первый платёж",
  "Оплачено",
  "Дата последней оплаты",
  "№ договора",
];

let passportSeq = 300_000;
const passport = () => `2615 ${passportSeq++}`;
const local = (phone: string) =>
  `8 ${phone.slice(2, 5)} ${phone.slice(5, 8)}-${phone.slice(8, 10)}-${phone.slice(10)}`;

interface Sample {
  file: string;
  phones: string[];
  passports: string[];
}

/**
 * Тетрадь магазина: 1 — рассрочка с просрочкой и паспортом; 2 — только клиент;
 * 3 — плохой номер; 4 — человек с паспортом уже на платформе (другой магазин);
 * 5 — выплаченная рассрочка, последняя оплата сегодня; 6 — повтор строки 1.
 */
function sample(linkedPassport: string, linkedPhone: string): Sample {
  const p = [randomPhone(), randomPhone(), "", linkedPhone, randomPhone()];
  const pass1 = passport();
  const rows = [
    HEAD,
    [
      "Евлоев Магомед Ахметович",
      local(p[0] as string),
      pass1,
      "14.03.1990",
      "Холодильник LG",
      "50 000",
      "60 000",
      "10 000",
      "6",
      shift(-4, 5),
      shift(-3, 5),
      "20 000",
      "",
      "Т-1",
    ],
    ["Костоев Ислам", p[1] as string, "", "", "", "", "", "", "", "", "", "", "", ""],
    ["Плохой Номер", "12345", "", "", "", "", "", "", "", "", "", "", "", ""],
    [
      "Ахильгова Мадина",
      p[3] as string,
      linkedPassport,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "Оздоев Руслан",
      p[4] as string,
      "",
      "",
      "Телевизор Samsung",
      "",
      "30 000",
      "",
      "3",
      "",
      shift(-5, 10),
      "30 000",
      todayRu(),
      "",
    ],
    [
      "Евлоев Магомед Ахметович",
      local(p[0] as string),
      pass1,
      "14.03.1990",
      "Холодильник LG",
      "50 000",
      "60 000",
      "10 000",
      "6",
      shift(-4, 5),
      shift(-3, 5),
      "20 000",
      "",
      "Т-1",
    ],
  ];
  return { file: book(rows), phones: p, passports: [pass1, linkedPassport] };
}

/** Человек с паспортом в другом магазине — потом его же переносит наш магазин. */
async function platformPerson(): Promise<{ phone: string; passport: string; personId: string }> {
  const other = await activeStore("Мебель Магас");
  const phone = randomPhone();
  const pass = passport();
  const [series, number] = pass.split(" ") as [string, string];
  const res = await call(other.orgToken, "POST", "/v1/org/clients", {
    lastName: "Ахильгова",
    firstName: "Мадина",
    birthDate: "1991-03-02",
    phone,
    passport: { series, number },
  });
  expect(res.statusCode, res.body).toBe(201);
  return { phone, passport: pass, personId: res.json().client.id as string };
}

async function count(sqlText: string, values: unknown[]): Promise<number> {
  const { rows } = await t.adminPool.query<{ n: string }>(sqlText, values);
  return Number(rows[0]?.n ?? 0);
}

async function personByPhone(orgId: string, phone: string): Promise<string> {
  const { rows } = await t.adminPool.query<{ person_id: string }>(
    `select person_id from org_clients where org_id = $1 and phone = $2`,
    [orgId, phone],
  );
  expect(rows, `нет покупателя ${phone}`).toHaveLength(1);
  return rows[0]?.person_id as string;
}

describe("перенос из тетради (E2.5, D-121)", () => {
  it("образец: xlsx с колонками и листом «Как заполнить»; узнаётся сам", async () => {
    const s = await activeStore();
    const res = await call(s.orgToken, "GET", "/v1/org/client-imports/template");
    expect(res.statusCode, res.body).toBe(200);
    const b = XLSX.read(Buffer.from(res.json().contentBase64, "base64"));
    expect(b.SheetNames).toHaveLength(2);
    const head = XLSX.utils.sheet_to_json<string[]>(
      b.Sheets[b.SheetNames[0] as string] as XLSX.WorkSheet,
      {
        header: 1,
      },
    )[0];
    expect(head).toContain("ФИО");
    expect(head).toContain("Телефон");
    // Образец без строк — проверка узнаёт все колонки, строк нет.
    const check = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "образец.xlsx",
      contentBase64: res.json().contentBase64,
    });
    expect(check.statusCode, check.body).toBe(200);
    expect(check.json().needsMapping).toBe(false);
    expect(check.json().columns.every((c: { field: string | null }) => c.field !== null)).toBe(
      true,
    );
    expect(check.json().stats.total).toBe(0);
  });

  it("проверка: колонки по-русски, ошибки по строкам; в базу ничего не пишет", async () => {
    const s = await activeStore();
    const linked = await platformPerson();
    const { file } = sample(linked.passport, linked.phone);
    const before = await count(`select count(*) as n from audit_log where actor_org_id = $1`, [
      s.orgId,
    ]);
    const persons = await count(`select count(*) as n from persons`, []);
    const res = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "тетрадь.xlsx",
      contentBase64: file,
    });
    expect(res.statusCode, res.body).toBe(200);
    const r = res.json();
    expect(r.importId).toBeNull();
    expect(r.needsMapping).toBe(false);
    expect(r.columns.map((c: { field: string | null }) => c.field)).toEqual([
      "fullName",
      "phone",
      "passport",
      "birthDate",
      "product",
      "cashPrice",
      "totalPrice",
      "down",
      "termMonths",
      "startDate",
      "firstDue",
      "paid",
      "lastPaidOn",
      "number",
    ]);
    expect(r.stats).toMatchObject({ total: 6, ready: 4, errors: 2, existing: 0, contracts: 2 });
    const bad = r.rows.filter((x: { status: string }) => x.status === "error");
    expect(bad.map((x: { row: number }) => x.row)).toEqual([4, 7]);
    expect(bad[0].issues[0]).toMatchObject({ field: "phone", level: "error" });
    expect(bad[1].issues.map((i: { code: string }) => i.code)).toContain("duplicateRow");
    // Ни людей, ни журнала: проверка — не загрузка (и не оракул «есть ли человек»).
    expect(await count(`select count(*) as n from persons`, [])).toBe(persons);
    expect(
      await count(`select count(*) as n from audit_log where actor_org_id = $1`, [s.orgId]),
    ).toBe(before);
    expect(await count(`select count(*) as n from imports where org_id = $1`, [s.orgId])).toBe(0);
  });

  it("колонки не узнаны — шаг «Колонки»; поправленные колонки работают", async () => {
    const s = await activeStore();
    const phone = randomPhone();
    const file = book([
      ["Кто", "Куда звонить"],
      ["Мальсагов Ибрагим", phone],
    ]);
    const first = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "x.xlsx",
      contentBase64: file,
    });
    expect(first.json().needsMapping).toBe(true);
    const run = await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "x.xlsx",
      contentBase64: file,
      columns: [],
    });
    expect(run.statusCode).toBe(400);
    expect(run.json().error.code).toBe("client_import.needs_mapping");
    const columns = [
      { index: 0, field: "fullName" },
      { index: 1, field: "phone" },
    ];
    const fixed = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "x.xlsx",
      contentBase64: file,
      columns,
    });
    expect(fixed.json()).toMatchObject({ needsMapping: false, stats: { ready: 1, errors: 0 } });
    const done = await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "x.xlsx",
      contentBase64: file,
      columns,
    });
    expect(done.statusCode, done.body).toBe(201);
    expect(done.json().result).toMatchObject({ clientsCreated: 1, errors: 0 });
    await personByPhone(s.orgId, phone);
  });

  it("загрузка: покупатели и рассрочки «из тетради», журнал; повтор файла ничего не задваивает", async () => {
    const s = await activeStore();
    const linked = await platformPerson();
    const { file, phones } = sample(linked.passport, linked.phone);
    const check = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "тетрадь.xlsx",
      contentBase64: file,
    });
    const columns = check.json().columns.map((c: { index: number; field: string | null }) => ({
      index: c.index,
      field: c.field,
    }));
    const body = { fileName: "тетрадь.xlsx", contentBase64: file, columns };
    const res = await call(s.orgToken, "POST", "/v1/org/client-imports", body);
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().result).toEqual({
      clientsCreated: 3,
      clientsLinked: 1,
      clientsExisting: 0,
      contractsCreated: 2,
      contractsExisting: 0,
      errors: 2,
    });
    const importId = res.json().importId as string;

    // Рассрочки: source = import, не подтверждены клиентом, без подписи.
    const { rows: cs } = await t.adminPool.query(
      `select status, source, confirmed_by_client, import_id, total_price, paid_total, remaining_total, notes
         from contracts where org_id = $1 order by total_price desc`,
      [s.orgId],
    );
    expect(cs).toHaveLength(2);
    expect(cs[0]).toMatchObject({
      status: "active",
      source: "import",
      confirmed_by_client: false,
      import_id: importId,
      total_price: "6000000",
      // Взнос 10 000 + оплачено по графику 20 000.
      remaining_total: "3000000",
    });
    expect(cs[0].notes).toContain("Т-1");
    expect(cs[1]).toMatchObject({ status: "completed", source: "import", remaining_total: "0" });
    expect(
      await count(
        `select count(*) as n from payments where org_id = $1 and (source <> 'import' or received_by is not null)`,
        [s.orgId],
      ),
    ).toBe(0);

    // Запись загрузки без файла и без значений ячеек (в файле паспорта, D-023).
    const { rows: imp } = await t.adminPool.query(
      `select kind, file_id, status, file_name, errors from imports where id = $1`,
      [importId],
    );
    expect(imp[0]).toMatchObject({
      kind: "contracts",
      file_id: null,
      status: "done",
      file_name: "тетрадь.xlsx",
    });
    expect(imp[0].errors.map((e: { row: number }) => e.row)).toEqual([4, 7]);
    expect(JSON.stringify(imp[0].errors)).not.toMatch(/12345|Плохой/);

    const { rows: log } = await t.adminPool.query<{ action: string; n: string }>(
      `select action, count(*) as n from audit_log where actor_org_id = $1
          and action in ('import.start', 'import.finish', 'client.import', 'client.link', 'contract.import')
        group by action order by action`,
      [s.orgId],
    );
    expect(Object.fromEntries(log.map((r) => [r.action, Number(r.n)]))).toEqual({
      "client.import": 3,
      "client.link": 1,
      "contract.import": 2,
      "import.finish": 1,
      "import.start": 1,
    });

    // Повтор того же файла: всё «уже загружено».
    const again = await call(s.orgToken, "POST", "/v1/org/client-imports", body);
    expect(again.statusCode, again.body).toBe(201);
    expect(again.json().result).toEqual({
      clientsCreated: 0,
      clientsLinked: 0,
      clientsExisting: 2,
      contractsCreated: 0,
      contractsExisting: 2,
      errors: 2,
    });
    expect(await count(`select count(*) as n from contracts where org_id = $1`, [s.orgId])).toBe(2);
    expect(await count(`select count(*) as n from org_clients where org_id = $1`, [s.orgId])).toBe(
      4,
    );
    expect(await count(`select count(*) as n from payments where org_id = $1`, [s.orgId])).toBe(3);
    // Проверка после загрузки тоже видит: уже загружено.
    const recheck = await call(s.orgToken, "POST", "/v1/org/client-imports/check", body);
    expect(recheck.json().stats).toMatchObject({ ready: 0, existing: 4, errors: 2 });

    // Даже если строка попала в загрузку дважды — ключ строки уникален в базе.
    await expect(
      t.adminPool.query(
        `update contracts set import_ref = (select min(import_ref) from contracts where org_id = $1)
          where org_id = $1 and import_ref = (select max(import_ref) from contracts where org_id = $1)`,
        [s.orgId],
      ),
    ).rejects.toThrow(/contracts_import_ref/);

    // Список загрузок.
    const list = await call(s.orgToken, "GET", "/v1/org/client-imports");
    expect(list.statusCode).toBe(200);
    expect(list.json().items).toHaveLength(2);
    expect(list.json().items[1]).toMatchObject({
      id: importId,
      status: "done",
      fileName: "тетрадь.xlsx",
    });

    // Карточка и список договоров: метка «Из тетради».
    const contracts = await call(s.orgToken, "GET", "/v1/org/contracts");
    expect(contracts.json().items.every((c: { imported: boolean }) => c.imported)).toBe(true);
    const id = contracts.json().items[0].id as string;
    expect((await call(s.orgToken, "GET", `/v1/org/contracts/${id}`)).json()).toMatchObject({
      imported: true,
      confirmedByClient: false,
    });
    void phones;
  });

  it("пример тетради для демо загружается как есть: 5 покупателей, 4 рассрочки, 2 ошибки", async () => {
    const s = await activeStore();
    const file = {
      fileName: "пример.xlsx",
      contentBase64: sampleBook(businessToday()).toString("base64"),
    };
    const check = await call(s.orgToken, "POST", "/v1/org/client-imports/check", file);
    const columns = check.json().columns.map((c: { index: number; field: string | null }) => ({
      index: c.index,
      field: c.field,
    }));
    const res = await call(s.orgToken, "POST", "/v1/org/client-imports", { ...file, columns });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().result).toMatchObject({ clientsCreated: 5, contractsCreated: 4, errors: 2 });
  });

  it("паспорт — только через link_client и вопрос человеку «Это вы дали?» (D-119)", async () => {
    const s = await activeStore();
    const linked = await platformPerson();
    const { file, phones } = sample(linked.passport, linked.phone);
    const res = await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "т.xlsx",
      contentBase64: file,
      columns: (
        await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
          fileName: "т.xlsx",
          contentBase64: file,
        })
      )
        .json()
        .columns.map((c: { index: number; field: string | null }) => ({
          index: c.index,
          field: c.field,
        })),
    });
    expect(res.statusCode, res.body).toBe(201);
    // Человек с платформы — тот же, а не второй с тем же паспортом.
    expect(await personByPhone(s.orgId, linked.phone)).toBe(linked.personId);
    const { rows: link } = await t.adminPool.query(
      `select entity_id from audit_log where actor_org_id = $1 and action = 'client.link'`,
      [s.orgId],
    );
    expect(link).toEqual([{ entity_id: linked.personId }]);

    // Вопрос ушёл и новому человеку с паспортом, и связанному; без паспорта — нет.
    const withPass = await personByPhone(s.orgId, phones[0] as string);
    const bare = await personByPhone(s.orgId, phones[1] as string);
    const { rows: asks } = await t.adminPool.query<{ person_id: string }>(
      `select person_id from lookup_grants
        where org_id = $1 and method = 'passport' and status = 'pending' and auto order by person_id`,
      [s.orgId],
    );
    expect(asks.map((a) => a.person_id).sort()).toEqual([withPass, linked.personId].sort());
    expect(
      await count(
        `select count(*) as n from org_passport_entries where org_id = $1 and person_id = $2`,
        [s.orgId, bare],
      ),
    ).toBe(0);
  });

  it("перенесённые не идут в сводку истории, рейтинг, кассу и «собрано» отчётов", async () => {
    const s = await activeStore();
    const linked = await platformPerson();
    const { file, phones } = sample(linked.passport, linked.phone);
    const columns = (
      await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
        fileName: "т.xlsx",
        contentBase64: file,
      })
    )
      .json()
      .columns.map((c: { index: number; field: string | null }) => ({
        index: c.index,
        field: c.field,
      }));
    const res = await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "т.xlsx",
      contentBase64: file,
      columns,
    });
    expect(res.statusCode, res.body).toBe(201);
    const personId = await personByPhone(s.orgId, phones[0] as string);
    const bare = await personByPhone(s.orgId, phones[1] as string);

    // Рассрочка просрочена, но клиент её не подтверждал — рейтинг как у человека без рассрочек.
    const facts = async (id: string) =>
      (await t.adminPool.query(`select public.app_rating_facts($1) as f`, [id])).rows[0]?.f;
    expect(await facts(personId)).toEqual(await facts(bare));

    // Человек сказал «Да, я дал» — сводка есть, но перенесённой рассрочки в ней нет.
    const buyer = await flow.buyerLogin(personId, phones[0] as string);
    const mine = await flow.call(buyer, "GET", "/v1/me/lookups");
    const q = (mine.json().pending as { id: string }[])[0];
    expect(q).toBeDefined();
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${q?.id}/approve`)).statusCode).toBe(
      200,
    );
    const sum = await call(s.orgToken, "GET", `/v1/org/clients/${personId}/history/summary`);
    expect(sum.statusCode, sum.body).toBe(200);
    expect(sum.json()).toMatchObject({ active: 0, monthlyLoadKop: 0, overdueNow: false });

    // Касса сегодня пустая: оплата «сегодня» из тетради — не деньги кассы.
    const cash = await call(s.orgToken, "GET", "/v1/org/cash");
    expect(cash.statusCode, cash.body).toBe(200);
    expect(cash.json()).toMatchObject({ totalKop: 0, count: 0 });
    // Мини-график «пришло по дням» на «Сегодня» — тоже без перенесённых оплат.
    const today = await call(s.orgToken, "GET", "/v1/org/today");
    expect(today.statusCode, today.body).toBe(200);
    expect(today.json().days.every((d: { amountKop: number }) => d.amountKop === 0)).toBe(true);
    const reports = await call(s.orgToken, "GET", "/v1/org/reports");
    expect(reports.statusCode, reports.body).toBe(200);
    expect(reports.json().months.every((m: { collectedKop: number }) => m.collectedKop === 0)).toBe(
      true,
    );
    // Перенесённые — не новые продажи.
    expect(reports.json().months.every((m: { newContracts: number }) => m.newContracts === 0)).toBe(
      true,
    );
  });

  it("номер человека платформы без паспорта — ошибка строки и поиск в журнал; лимит — до проверки номера", async () => {
    const s = await activeStore();
    const taken = await platformPerson();
    const free = randomPhone();
    const run = (rows: string[][]) =>
      call(s.orgToken, "POST", "/v1/org/client-imports", {
        fileName: "т.xlsx",
        contentBase64: book([["ФИО", "Телефон", "Паспорт"], ...rows]),
        columns: [
          { index: 0, field: "fullName" },
          { index: 1, field: "phone" },
          { index: 2, field: "passport" },
        ],
      });
    const first = await run([["Ахильгова Мадина", taken.phone, ""]]);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json().rows[0].issues.at(-1).code).toBe("client.phone_taken");
    expect(
      await count(
        `select count(*) as n from audit_log where actor_org_id = $1 and action = 'person.lookup'`,
        [s.orgId],
      ),
    ).toBe(1);

    // Лимит поиска исчерпан: и свободный номер не проверяется (иначе перебор без счёта).
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $2, $1, 'person.lookup', 'person' from generate_series(1, $3)`,
      [s.orgId, s.userId, PERSON_LOOKUP.perOrgDay.active],
    );
    const limited = await run([["Мальсагов Ибрагим", free, ""]]);
    expect(limited.json().result).toMatchObject({ clientsCreated: 0, errors: 1 });
    expect(limited.json().rows[0].issues.at(-1).code).toBe("client.limit");
    expect(await count(`select count(*) as n from person_phones where phone = $1`, [free])).toBe(0);

    // Лимит проверок паспорта исчерпан: новый паспорт тоже не проверяется.
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $2, $1, 'client.link_denied', 'person' from generate_series(1, $3)`,
      [s.orgId, s.userId, CLIENTS.linkFailsPerOrgDay],
    );
    const withPassport = await run([["Мальсагов Ибрагим", free, passport()]]);
    expect(withPassport.json().rows[0].issues.at(-1).code).toBe("client.limit");
    expect(await count(`select count(*) as n from person_phones where phone = $1`, [free])).toBe(0);
  });

  it("один номер у двух людей (братья, номер отца) — ошибка, а не чужая рассрочка", async () => {
    const s = await activeStore();
    const phone = randomPhone();
    const head = ["ФИО", "Телефон", "Товар", "Сумма в рассрочку", "Срок", "Первый платёж"];
    const due = shift(-1, 10);
    const columns = [
      { index: 0, field: "fullName" },
      { index: 1, field: "phone" },
      { index: 2, field: "product" },
      { index: 3, field: "totalPrice" },
      { index: 4, field: "termMonths" },
      { index: 5, field: "firstDue" },
    ];
    const inFile = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "т.xlsx",
      contentBase64: book([
        head,
        ["Евлоев Ахмед", phone, "Диван", "30 000", "3", due],
        ["Евлоев Магомед", phone, "Шкаф", "20 000", "3", due],
      ]),
      columns,
    });
    expect(inFile.json().stats).toMatchObject({ ready: 1, errors: 1 });
    expect(inFile.json().rows[0].issues[0].code).toBe("samePhoneOtherName");

    await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "т.xlsx",
      contentBase64: book([head, ["Евлоев Ахмед", phone, "Диван", "30 000", "3", due]]),
      columns,
    });
    const later = await call(s.orgToken, "POST", "/v1/org/client-imports", {
      fileName: "т2.xlsx",
      contentBase64: book([head, ["Евлоев Магомед", phone, "Шкаф", "20 000", "3", due]]),
      columns,
    });
    expect(later.json().result).toMatchObject({ contractsCreated: 0, errors: 1 });
    expect(later.json().rows[0].issues.map((i: { code: string }) => i.code)).toContain(
      "clientOtherName",
    );
    expect(await count(`select count(*) as n from contracts where org_id = $1`, [s.orgId])).toBe(1);
  });

  it("права: только владелец; без входа — 401; чужой магазин не видит загрузок", async () => {
    const s = await activeStore();
    const phone = randomPhone();
    const file = book([
      ["ФИО", "Телефон"],
      ["Мальсагов Ибрагим", phone],
    ]);
    const body = {
      fileName: "x.xlsx",
      contentBase64: file,
      columns: [
        { index: 0, field: "fullName" },
        { index: 1, field: "phone" },
      ],
    };
    expect((await call(s.orgToken, "POST", "/v1/org/client-imports", body)).statusCode).toBe(201);
    const persons = await count(`select count(*) as n from persons`, []);
    for (const role of ["manager", "cashier", "viewer"] as const) {
      const m = await flow.member(s.orgId, role);
      for (const [method, url, payload] of [
        ["GET", "/v1/org/client-imports/template", undefined],
        ["GET", "/v1/org/client-imports", undefined],
        ["POST", "/v1/org/client-imports/check", body],
        ["POST", "/v1/org/client-imports", body],
      ] as const) {
        const res = await call(m.orgToken, method, url, payload);
        expect(res.statusCode, `${role} ${method} ${url}`).toBe(403);
      }
    }
    expect((await app.inject({ method: "GET", url: "/v1/org/client-imports" })).statusCode).toBe(
      401,
    );
    expect(await count(`select count(*) as n from persons`, [])).toBe(persons);

    // Другой магазин: своих загрузок нет, чужих не видит; тот же файл — свои клиенты.
    const other = await activeStore("Мебель Магас");
    expect((await call(other.orgToken, "GET", "/v1/org/client-imports")).json().items).toEqual([]);
    // Функции базы без права — отказ и мимо API.
    await expect(t.appPool.query(`select public.import_known('{}', '{}')`)).rejects.toThrow();
  });

  it("лимиты: строк больше rowsMax — 400; одна загрузка магазина за раз — 409", async () => {
    const s = await activeStore();
    const rows = [["ФИО", "Телефон"]];
    for (let i = 0; i <= CLIENT_IMPORT.rowsMax; i++) rows.push([`Фамилия Имя${i}`, randomPhone()]);
    const big = await call(s.orgToken, "POST", "/v1/org/client-imports/check", {
      fileName: "big.xlsx",
      contentBase64: book(rows),
    });
    expect(big.statusCode).toBe(400);
    expect(big.json().error.code).toBe("client_import.too_many_rows");

    const { rows: u } = await t.adminPool.query<{ id: string }>(
      `insert into imports (org_id, status, created_by, kind, file_name, started_at)
       values ($1, 'importing', $2, 'contracts', 'идёт.xlsx', now()) returning id`,
      [s.orgId, s.userId],
    );
    const body = {
      fileName: "x.xlsx",
      contentBase64: book([
        ["ФИО", "Телефон"],
        ["Мальсагов Ибрагим", randomPhone()],
      ]),
      columns: [
        { index: 0, field: "fullName" },
        { index: 1, field: "phone" },
      ],
    };
    const busy = await call(s.orgToken, "POST", "/v1/org/client-imports", body);
    expect(busy.statusCode).toBe(409);
    expect(busy.json().error.code).toBe("client_import.running");
    // Зависшая дольше staleMinutes — не держит магазин.
    await t.adminPool.query(
      `update imports set started_at = now() - make_interval(mins => $2) where id = $1`,
      [u[0]?.id, CLIENT_IMPORT.staleMinutes + 1],
    );
    expect((await call(s.orgToken, "POST", "/v1/org/client-imports", body)).statusCode).toBe(201);
    const { rows: st } = await t.adminPool.query(`select status from imports where id = $1`, [
      u[0]?.id,
    ]);
    expect(st[0]?.status).toBe("failed");
  });
});
