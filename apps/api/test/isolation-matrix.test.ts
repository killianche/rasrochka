// Изоляция по всему API глазами злоумышленника (разбор
// 2026-11-04-client-app-and-isolation, угол 1). Один проход по матрице
// support/route-matrix.ts: каждый маршрут OpenAPI × каждый, кто зовёт:
// без входа, сотрудники своего магазина в четырёх ролях, владельцы магазинов
// в особых статусах, покупатель, другой покупатель, админ. Что должно выйти —
// из @rasrochka/rules (canOrg, ORG_ACTION_NEEDS, orgCan, canPlatform) и
// config.action маршрута, а не руками. Для чужого — id объектов магазина A
// и чужого покупателя: ответ 403/404 и в нём нет чужих данных; данные
// магазина A после всех попыток — те же байты.
// Новый маршрут без строки в матрице валит первый тест.

import { randomBytes, randomUUID } from "node:crypto";
import {
  businessToday,
  canOrg,
  canPlatform,
  isOrgAction,
  ORG_ACTION_NEEDS,
  type OrgAction,
  type OrgRole,
  type OrgStatus,
  orgCan,
  type PlatformAction,
  type PlatformRole,
} from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import { SignedFileUrls } from "../src/files/signed-url";
import {
  bearer,
  type CapturedCodes,
  login,
  randomPhone,
  startApp,
  switchOrg,
} from "./support/business";
import { TEST_JWT_SECRET } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { exampleContract, ids, seedBase } from "./support/fixtures";
import { type Foreign, type Own, ROUTE_MATRIX, type RouteRow } from "./support/route-matrix";
import { extraIds, seedEveryTable } from "./support/seed-every-table";

const KEY = randomBytes(32).toString("base64");

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;

/** Кто зовёт. token null — без входа. */
interface Caller {
  name: string;
  token: string | null;
  kind: "anon" | "staff" | "client" | "admin";
  role?: OrgRole;
  status?: OrgStatus;
  platformRole?: PlatformRole;
  /** Покупатель подтвердил личность на этом входе (D-079). */
  verified?: boolean;
}

const callers: Caller[] = [];
const byName = (name: string) => {
  const c = callers.find((x) => x.name === name);
  if (c === undefined) throw new Error(`нет вызывающего ${name}`);
  return c;
};

/** Чужие объекты: магазин A и его покупатель. */
const foreign: Record<Foreign, string> = {
  orgA: ids.orgA,
  contractA: ids.contractA,
  draftA: extraIds.draft,
  personA: ids.clientPerson,
  productA: extraIds.product,
  tariffA: ids.tariffA,
  paymentA: extraIds.payment,
  claimA: "",
  fileA: extraIds.file,
  importA: extraIds.importId,
  documentA: "",
  clientDocA: extraIds.clientDoc,
  rejectionA: extraIds.rejection,
  staffUserA: ids.ownerA,
  inviteA: extraIds.invite,
  hardshipA: "",
};

/** Свои объекты магазина B: путь — свой, чужое — в теле или во втором параметре. */
const own: Record<Own, string> = {
  draftB: randomUUID(),
  productB: randomUUID(),
  tariffB: randomUUID(),
  photoB: randomUUID(),
};

/**
 * Строки, по которым видно данные магазина A и его покупателя: номера
 * договоров, имя и телефон клиента, названия товара, условий, филиала, ключ
 * файла. Ни одна не должна попасть в ответ чужому.
 */
const MARKERS = [
  "А-000001",
  "А-000002",
  "М-000001",
  "Albakov",
  "Murad",
  "+79280000003",
  "Samsung Galaxy A55",
  "Смартфон",
  "Стандарт",
  "Электроника Назрань",
  "Центральный",
  "a/contract.pdf",
  "Перевёл со своей карты",
  "0601234567",
  "+79280000099",
];

/** Id объектов магазина A и его людей — их тоже не должно быть в ответе чужому (п. 4). */
const foreignIds = () => [
  ids.orgA,
  ids.ownerA,
  ids.clientUser,
  ...Object.values(foreign).filter((v) => v !== ""),
];

const mskToday = () => businessToday();

/** Отпечаток данных магазина A по всем таблицам с org_id или contract_id. */
async function fingerprintA(): Promise<Record<string, string>> {
  const { rows: tables } = await t.adminPool.query<{ name: string; col: string }>(
    `select c.relname as name, a.attname as col
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       join pg_attribute a on a.attrelid = c.oid and not a.attisdropped
      where n.nspname = 'public' and c.relkind in ('r','p') and a.attname in ('org_id','contract_id')
      order by c.relname, a.attname`,
  );
  const seen = new Set<string>();
  const out: Record<string, string> = {};
  for (const { name, col } of tables) {
    if (seen.has(name)) continue;
    seen.add(name);
    const where =
      col === "org_id"
        ? `x.org_id = '${ids.orgA}'`
        : `x.contract_id in (select id from contracts where org_id = '${ids.orgA}')`;
    const { rows } = await t.adminPool.query<{ h: string }>(
      `select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h from ${name} x where ${where}`,
    );
    out[name] = rows[0]?.h ?? "";
  }
  const { rows } = await t.adminPool.query<{ h: string }>(
    `select md5(x::text) as h from orgs x where id = '${ids.orgA}'`,
  );
  out.orgs = rows[0]?.h ?? "";
  return out;
}

let before: Record<string, string>;

/** Подтвердить личность на этом входе датой рождения (D-079). */
async function verifyIdentity(token: string): Promise<void> {
  const res = await app.inject({
    method: "POST",
    url: "/v1/me/identity",
    headers: bearer(token),
    payload: { birthDate: BIRTH },
  });
  expect(res.json(), res.body).toMatchObject({ ok: true });
}

const BIRTH = "1990-01-01";

async function staffIn(orgId: string, role: OrgRole): Promise<string> {
  const s = await login(app, codes, "business");
  await t.adminPool.query(
    `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
    [orgId, s.userId, role],
  );
  return switchOrg(app, s, orgId);
}

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
  await seedEveryTable(t.adminPool);
  ({ app, codes } = await startApp(t, {
    env: {
      DATA_ENCRYPTION_KEY: KEY,
      PASSPORT_HMAC_KEY: randomBytes(32).toString("base64"),
      DEMO_LOGIN: "1",
      TOTP_DEMO_ON_SCREEN: "1",
    },
  }));
  const { orgB } = ids;
  // ИНН и телефон магазина A — признаки утечки строки orgs.
  await t.adminPool.query(
    `update orgs set inn = '0601234567', phone = '+79280000099' where id = $1`,
    [ids.orgA],
  );

  // Сотрудники магазина B (работает) — все четыре роли.
  for (const role of ["owner", "manager", "cashier", "viewer"] as const) {
    callers.push({
      name: `B:${role}`,
      token: await staffIn(orgB, role),
      kind: "staff",
      role,
      status: "active",
    });
  }
  // Сотрудник двух магазинов: смотрит A, владеет B, работает в контексте B (п. 5).
  {
    const s = await login(app, codes, "business");
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'viewer', 'active'), ($3, $2, 'owner', 'active')`,
      [ids.orgA, s.userId, orgB],
    );
    callers.push({
      name: "AB:owner",
      token: await switchOrg(app, s, orgB),
      kind: "staff",
      role: "owner",
      status: "active",
    });
  }
  // Свои объекты магазина B: товар с фото и условия (клиент и черновик — ниже).
  await t.adminPool.query(
    `insert into products (id, org_id, title, price, status) values ($1, $2, 'Диван Б', 3000000, 'active')`,
    [own.productB, orgB],
  );
  await t.adminPool.query(
    `insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
     values ($1, 'catalog', 'b/photo.jpg', 'image/jpeg', 1000, 'synthetic-sha', 'private', $2)`,
    [own.photoB, orgB],
  );
  await t.adminPool.query(`insert into product_photos (product_id, file_id) values ($1, $2)`, [
    own.productB,
    own.photoB,
  ]);
  await t.adminPool.query(
    `insert into tariffs (id, org_id, name, price_min, price_max, terms, markup_mode, markup_table,
                          down_min_bp, down_max_bp)
     values ($1, $2, 'Мебель', 1000000, 100000000, '{3,6}', 'table', '{"3":1000,"6":1800}', 2000, 8000)`,
    [own.tariffB, orgB],
  );

  // Магазины в особых статусах: владелец и кассир. Выбрать магазин можно, пока
  // он работает, — статус меняется после (так же сессия переживает решение админки).
  for (const status of ["pending", "suspended", "rejected", "blocked"] as const) {
    const orgId = randomUUID();
    await t.adminPool.query(
      `insert into orgs (id, kind, name, status) values ($1, 'store', $2, 'active')`,
      [orgId, `Магазин ${status}`],
    );
    for (const role of ["owner", "cashier"] as const) {
      callers.push({
        name: `${status}:${role}`,
        token: await staffIn(orgId, role),
        kind: "staff",
        role,
        status,
      });
    }
    await t.adminPool.query(`update orgs set status = $2 where id = $1`, [orgId, status]);
  }

  // Покупатель A — владелец договора A (seedBase: +79280000003).
  // Код из seedEveryTable мешал бы запросить новый (раз в минуту).
  await t.adminPool.query(`delete from otp_codes where phone = '+79280000003'`);
  await t.adminPool.query(`update persons set birth_date = $2 where id = $1`, [
    ids.clientPerson,
    BIRTH,
  ]);
  const buyerA = await login(app, codes, "client", "+79280000003");
  await verifyIdentity(buyerA.accessToken);
  callers.push({ name: "buyerA", token: buyerA.accessToken, kind: "client", verified: true });
  // Его «я оплатил» со скриншотом — чужой платёж для проверок магазина B.
  const claim = await app.inject({
    method: "POST",
    url: `/v1/me/contracts/${ids.contractA}/payment-claims`,
    headers: { ...bearer(buyerA.accessToken), "idempotency-key": randomUUID() },
    payload: {
      amountKop: 100_000,
      method: "card_transfer",
      paidOn: mskToday(),
      comment: "Перевёл со своей карты",
      screenshot:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    },
  });
  expect(claim.statusCode, claim.body).toBe(200);
  foreign.claimA = claim.json<{ paymentId: string }>().paymentId;
  const { rows: docs } = await t.adminPool.query<{ id: string }>(
    `select id from contract_documents where contract_id = $1 limit 1`,
    [ids.contractA],
  );
  foreign.documentA = String(docs[0]?.id);
  const { rows: asks } = await t.adminPool.query<{ id: string }>(
    `select id from hardship_requests where contract_id = $1 limit 1`,
    [ids.contractA],
  );
  foreign.hardshipA = String(asks[0]?.id);

  // Другой покупатель — со своим договором в магазине B.
  const buyerB = await login(app, codes, "client");
  const personB = randomUUID();
  const contractB = randomUUID();
  await t.adminPool.query(
    `insert into persons (id, user_id, last_name, first_name, birth_date) values ($1, $2, 'Евлоев', 'Ахмед', $3)`,
    [personB, buyerB.userId, BIRTH],
  );
  await verifyIdentity(buyerB.accessToken);
  await t.adminPool.query(
    `begin;
     insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, cash_price,
         down_payment, financed_amount, markup_amount, total_price, installments_total, term_months,
         payment_day, first_due_date, remaining_total, status, activated_at)
       values ('${contractB}', '${orgB}', 'Б-000001', '${personB}', '${ids.ownerB}', '{}',
         ${exampleContract.cashPrice}, ${exampleContract.downPayment}, ${exampleContract.financedAmount},
         ${exampleContract.markupAmount}, ${exampleContract.totalPrice}, ${exampleContract.installmentsTotal},
         6, 5, '2026-12-05', ${exampleContract.installmentsTotal}, 'active', now());
     insert into installments (contract_id, seq, due_date, amount)
       select '${contractB}', g, ('2026-12-05'::date + ((g - 1) || ' months')::interval)::date,
              case when g = 6 then 696800 else 710000 end
         from generate_series(1, 6) g;
     insert into contract_items (contract_id, name, qty, unit_price, amount)
       values ('${contractB}', 'Диван', 1, ${exampleContract.cashPrice}, ${exampleContract.cashPrice});
     commit;`,
  );
  callers.push({ name: "buyerB", token: buyerB.accessToken, kind: "client", verified: true });
  // Он же — клиент магазина B с черновиком: свой объект для проверки «чужое в теле».
  await t.adminPool.query(`insert into org_clients (org_id, person_id) values ($1, $2)`, [
    orgB,
    personB,
  ]);
  await t.adminPool.query(
    `insert into contracts (id, org_id, number, person_id, created_by, tariff_id, tariff_snapshot, cash_price,
        down_payment, financed_amount, markup_amount, total_price, installments_total, term_months,
        payment_day, first_due_date, remaining_total)
     values ($1, $2, 'Б-000002', $3, $4, $5, '{}', 4599000, 1000000, 3599000, 647800, 5246800, 4246800,
        6, 5, '2026-12-05', 4246800)`,
    [own.draftB, orgB, personB, ids.ownerB, own.tariffB],
  );
  // Поручитель договора A, вписанный магазином без согласия (статус paper):
  // договор покупателя ему не виден (ревью угла 1, п. 1). В подписанный
  // договор поручителя не вписать — триггеры на время подготовки выключены.
  const guarantor = await login(app, codes, "client");
  const guarantorPerson = randomUUID();
  await t.adminPool.query(
    `insert into persons (id, user_id, last_name, first_name, birth_date) values ($1, $2, 'Оздоев', 'Ислам', $3)`,
    [guarantorPerson, guarantor.userId, BIRTH],
  );
  await verifyIdentity(guarantor.accessToken);
  const g = await t.adminPool.connect();
  try {
    await g.query("set session_replication_role = replica");
    await g.query(
      `insert into contract_guarantors (contract_id, person_id, status) values ($1, $2, 'paper')`,
      [ids.contractA, guarantorPerson],
    );
  } finally {
    await g.query("set session_replication_role = origin");
    g.release();
  }
  callers.push({
    name: "guarantorA",
    token: guarantor.accessToken,
    kind: "client",
    verified: true,
  });
  // Человек без договоров.
  const nobody = await login(app, codes, "client");
  callers.push({ name: "nobody", token: nobody.accessToken, kind: "client" });

  // Админы платформы: со всеми правами и поддержка (только смотреть).
  const box = new SecretBox(Buffer.from(KEY, "base64"));
  for (const role of ["superadmin", "support"] as const) {
    const phone = randomPhone();
    const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
    const s = await login(app, codes, "business", phone);
    const step = await app.inject({
      method: "POST",
      url: "/v1/auth/second-step",
      headers: bearer(s.accessToken),
      payload: { code: totpCode(secret, totpStep(Date.now())) },
    });
    expect(step.statusCode, step.body).toBe(200);
    callers.push({
      name: `admin:${role}`,
      token: s.accessToken,
      kind: "admin",
      platformRole: role,
    });
  }
  callers.push({ name: "anon", token: null, kind: "anon" });
  before = await fingerprintA();
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

/** Маршруты приложения из OpenAPI: «GET /v1/org/contracts/{id}». */
async function openapiRoutes(): Promise<string[]> {
  const res = await app.inject({ method: "GET", url: "/v1/openapi.json" });
  const doc = res.json<{ paths: Record<string, Record<string, unknown>> }>();
  return Object.entries(doc.paths).flatMap(([path, ops]) =>
    Object.keys(ops).map((m) => `${m.toUpperCase()} ${path}`),
  );
}

/** Действие маршрута (config.action) по ключу матрицы. */
function actionOf(key: string): string | null {
  const [method, path] = key.split(" ") as [string, string];
  const url = path.replace(/\{(\w+)\}/g, ":$1");
  const row = app.routeActions.find((r) => r.method === method && r.url === url);
  return row?.action ?? null;
}

const fill = (path: string, params: Record<string, string>) =>
  path.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? randomUUID());

/** "@contractA" → id; "@today" → сегодня по Москве; "@random" — новый uuid. */
function resolve(value: unknown): unknown {
  if (typeof value === "string" && value.startsWith("@")) {
    const ref = value.slice(1);
    if (ref === "today") return mskToday();
    if (ref === "month") return mskToday().slice(0, 7);
    if (ref === "random") return randomUUID();
    return foreign[ref as Foreign];
  }
  if (Array.isArray(value)) return value.map(resolve);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v)]));
  }
  return value;
}

async function call(
  caller: Caller,
  key: string,
  opts: { params?: Record<string, string>; body?: unknown; query?: Record<string, string> } = {},
) {
  const [method, path] = key.split(" ") as [string, string];
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  return app.inject({
    method: method as "GET",
    url: fill(path, opts.params ?? {}) + qs,
    headers: {
      ...(caller.token ? bearer(caller.token) : {}),
      "idempotency-key": randomUUID(),
    },
    ...(opts.body !== undefined && method !== "GET" ? { payload: opts.body as object } : {}),
  });
}

/** Ожидание для сотрудника по матрице прав и статусу магазина. */
function staffMay(caller: Caller, action: OrgAction): boolean {
  return canOrg(caller.role, action) && orgCan(caller.status, ORG_ACTION_NEEDS[action] ?? "write");
}

const leaks = (body: string) => [...MARKERS, ...foreignIds()].filter((m) => body.includes(m));

/** Ответ — отказ схемы (тело или адрес не прошли проверку): до обработчика запрос не дошёл. */
const schemaRejected = (status: number, body: string) =>
  status === 400 && body.includes('"request.invalid"');

describe("матрица изоляции", () => {
  it("каждый маршрут OpenAPI — строка матрицы, и наоборот", async () => {
    const routes = (await openapiRoutes()).sort();
    expect(routes.filter((r) => !(r in ROUTE_MATRIX))).toEqual([]);
    expect(Object.keys(ROUTE_MATRIX).filter((r) => !routes.includes(r))).toEqual([]);
  });

  it("действие маршрута согласовано с guard: org — действие магазина, platform — админки, остальные — без", () => {
    const wrong: string[] = [];
    for (const [key, row] of Object.entries(ROUTE_MATRIX)) {
      const action = actionOf(key);
      const kind = action === null ? "none" : isOrgAction(action as OrgAction) ? "org" : "platform";
      const want = row.guard === "org" ? "org" : row.guard === "platform" ? "platform" : "none";
      if (kind !== want) wrong.push(`${key}: guard ${row.guard}, действие ${action}`);
    }
    expect(wrong).toEqual([]);
  });

  it("каждый × каждый маршрут: ответ — по правилам из packages/rules", async () => {
    const wrong: string[] = [];
    for (const [key, row] of Object.entries(ROUTE_MATRIX)) {
      const action = actionOf(key);
      for (const caller of callers) {
        // Свои объекты не трогаем: случайные id и пустое тело. Разрешено — до
        // обработчика дошли (400/404/200), запрещено — 401/403 до разбора тела.
        const res = await call(caller, key, { body: {} });
        const got = res.statusCode;
        let want: "pass" | "401" | "403" | "any";
        switch (row.guard) {
          case "public":
          case "signed":
            want = "any";
            break;
          case "session":
            want = caller.kind === "anon" ? "401" : "any";
            break;
          case "client":
            want =
              caller.kind === "anon"
                ? "401"
                : caller.kind === "client" && (row.beforeIdentity || caller.verified)
                  ? "pass"
                  : "403";
            break;
          case "platform":
            want =
              caller.kind === "anon"
                ? "401"
                : caller.kind === "admin" &&
                    canPlatform(caller.platformRole, action as PlatformAction)
                  ? "pass"
                  : "403";
            break;
          case "org":
            want =
              caller.kind === "anon"
                ? "401"
                : caller.kind === "staff" && staffMay(caller, action as OrgAction)
                  ? "pass"
                  : "403";
            break;
        }
        const ok =
          got < 500 &&
          (want === "any" ||
            (want === "pass" && got !== 401 && got !== 403) ||
            String(got) === want);
        if (!ok)
          wrong.push(
            `${key} ← ${caller.name}: ждали ${want}, пришло ${got} ${res.body.slice(0, 120)}`,
          );
      }
    }
    expect(wrong).toEqual([]);
  }, 240_000);

  // Чтение чужого по id — строго 403/404 (лучше 404: не подтверждаем, что
  // объект есть). Запись с чужим id — любой отказ 4xx; что ничего не записано,
  // доказывает отпечаток данных магазина A в последнем тесте.
  it("чужой магазин: чтение по чужому id — 403/404, запись — отказ, в ответе нет чужих данных", async () => {
    const wrong: string[] = [];
    const attackers = [
      "B:owner",
      "B:manager",
      "B:cashier",
      "B:viewer",
      "AB:owner",
      "pending:owner",
      "suspended:owner",
    ];
    for (const [key, row] of Object.entries(ROUTE_MATRIX)) {
      if (row.guard !== "org") continue;
      // Создание без чужих id (новый товар, клиент, условия): чужое сюда не
      // передать — его роли и статусы проверяет проход выше.
      const sendsNothing = !row.params && !row.body && !row.query && !key.startsWith("GET ");
      if (sendsNothing) continue;
      const params = Object.fromEntries(
        Object.entries(row.params ?? {}).map(([k, f]) => [k, foreign[f]]),
      );
      for (const name of attackers) {
        const caller = byName(name);
        const res = await call(caller, key, {
          params,
          body: resolve(row.body ?? {}),
          ...(row.query ? { query: resolve(row.query) as Record<string, string> } : {}),
        });
        const got = res.statusCode;
        const leaked = leaks(res.body).filter((m) => !(row.shows ?? []).includes(m));
        const read = key.startsWith("GET ");
        // Отказ схемы не считается: обработчик не дошёл до проверки владельца (п. 3).
        const statusOk =
          !schemaRejected(got, res.body) &&
          (row.params === undefined
            ? got < 500
            : read
              ? got === 403 || got === 404
              : got >= 400 && got < 500);
        if (!statusOk || leaked.length > 0) {
          wrong.push(
            `${key} ← ${name}: ${got}${leaked.length ? ` утекло ${leaked.join(", ")}` : ""} ${res.body.slice(0, 160)}`,
          );
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 240_000);

  it("свой объект в пути, чужой — в теле или во втором параметре: отказ, без чужих данных", async () => {
    const wrong: string[] = [];
    for (const [key, row] of Object.entries(ROUTE_MATRIX)) {
      if (row.own === undefined) continue;
      const params = Object.fromEntries(
        Object.entries(row.own.params).map(([k, ref]) => [
          k,
          ref in own ? own[ref as Own] : foreign[ref as Foreign],
        ]),
      );
      const body = JSON.parse(
        JSON.stringify(row.own.body ?? {}).replace('"@photoB"', JSON.stringify(own.photoB)),
      );
      for (const name of ["B:owner", "AB:owner"]) {
        const res = await call(byName(name), key, { params, body: resolve(body) });
        const leaked = leaks(res.body);
        if (
          res.statusCode < 400 ||
          res.statusCode >= 500 ||
          schemaRejected(res.statusCode, res.body) ||
          leaked.length
        ) {
          wrong.push(
            `${key} ← ${name}: ${res.statusCode} ${leaked.join(", ")} ${res.body.slice(0, 160)}`,
          );
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("чужой покупатель, поручитель без согласия и человек без договоров: чужой договор — 404", async () => {
    const wrong: string[] = [];
    for (const [key, row] of Object.entries(ROUTE_MATRIX)) {
      if (row.guard !== "client") continue;
      const params = Object.fromEntries(
        Object.entries(row.params ?? {}).map(([k, f]) => [k, foreign[f]]),
      );
      for (const name of ["buyerB", "guarantorA", "nobody"]) {
        const res = await call(byName(name), key, { params, body: resolve(row.body ?? {}) });
        const leaked = leaks(res.body);
        // По чужому id: без подтверждённой личности — 403 до любого чтения,
        // с ней — 404. Списки (без id) — только своё: без чужих данных.
        const want = row.params === undefined ? null : byName(name).verified ? [404] : [403, 404];
        const statusOk = want === null ? res.statusCode < 500 : want.includes(res.statusCode);
        if (!statusOk || leaked.length > 0) {
          wrong.push(
            `${key} ← ${name}: ${res.statusCode} ${leaked.join(", ")} ${res.body.slice(0, 160)}`,
          );
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("сотрудник и админ не ходят в маршруты покупателя, покупатель — в маршруты магазина", async () => {
    // Покрыто таблицей выше; здесь — явная подмена: сотрудник магазина A по своему договору.
    const ownerA = await login(app, codes, "business", "+79280000001");
    const token = await switchOrg(app, ownerA, ids.orgA);
    const res = await app.inject({
      method: "POST",
      url: `/v1/me/contracts/${ids.contractA}/payment-claims`,
      headers: { ...bearer(token), "idempotency-key": randomUUID() },
      payload: { amountKop: 100_000, method: "card_transfer", paidOn: mskToday() },
    });
    expect(res.statusCode).toBe(403);
  });

  it("подписанные ссылки: подпись одного файла не открывает другой; без подписи — 404", async () => {
    const urls = new SignedFileUrls(TEST_JWT_SECRET);
    const other = urls.url(randomUUID());
    const swapped = other.replace(/\/v1\/files\/[^?]+/, `/v1/files/${foreign.fileA}`);
    expect((await app.inject({ method: "GET", url: swapped })).statusCode).toBe(404);
    expect(
      (await app.inject({ method: "GET", url: `/v1/files/${foreign.fileA}?exp=9999999999&sig=x` }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/v1/contract-documents/${foreign.documentA}?exp=9999999999&sig=x`,
        })
      ).statusCode,
    ).toBe(404);
    for (const url of ["/v1/photo-link"]) {
      const res = await app.inject({
        method: "GET",
        url,
        headers: { "x-photo-link": "a".repeat(64) },
      });
      expect(res.statusCode).toBe(404);
    }
  });

  it("выбрать чужой магазин нельзя", async () => {
    const res = await call(byName("B:owner"), "POST /v1/auth/switch-org", {
      body: { orgId: ids.orgA },
    });
    expect(res.statusCode).toBe(403);
    expect(leaks(res.body)).toEqual([]);
  });

  it("данные магазина A после всех попыток — те же байты", async () => {
    const after = await fingerprintA();
    const changed = Object.keys(before).filter((k) => before[k] !== after[k]);
    expect(changed).toEqual([]);
  });
});

export type { RouteRow };
