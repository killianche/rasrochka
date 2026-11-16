// RLS: изоляция магазинов и клиента — перенос раздела RLS из
// docs/spec/verify-schema.test.sql. В отличие от SQL-скрипта, здесь нет
// `set role`: API по-настоящему подключается ролью app_api и ставит контекст
// через withRlsContext — ровно так, как будут работать маршруты.
import { randomUUID } from "node:crypto";
import { count, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client";
import { createPool } from "../src/db/pool";
import { checkDbRole, type RlsContext, withRlsContext } from "../src/db/rls";
import { contracts, installments, payments } from "../src/db/schema";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";
import { expectPgError } from "./support/pg-error";

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
  // Подтверждённый платёж магазина A: посторонний не должен видеть и его.
  await t.adminDb.insert(payments).values({
    orgId: ids.orgA,
    contractId: ids.contractA,
    amount: 710000n,
    paidOn: "2026-12-05",
    method: "cash",
    // «Ждёт подтверждения»: подтверждённый платёж без разнесения база не примет (0017).
    source: "client_report",
    status: "pending",
    receivedBy: ids.ownerA,
    idempotencyKey: randomUUID(),
  });
  // Вход покупателя, подтвердивший личность (D-079): без него договоры не видны (0020).
  await t.adminPool.query(
    `insert into sessions (id, user_id, app, refresh_token_hash, expires_at, identity_verified_at)
     values ($1, $2, 'client', 'synthetic', now() + interval '1 day', now()),
            ($3, $2, 'client', 'synthetic-2', now() + interval '1 day', null)`,
    [CLIENT_SESSION, ids.clientUser, UNVERIFIED_SESSION],
  );
});

afterAll(async () => {
  await t.drop();
});

const businessA: RlsContext = { userId: ids.ownerA, orgId: ids.orgA, surface: "business" };
const businessB: RlsContext = { userId: ids.ownerB, orgId: ids.orgB, surface: "business" };
const CLIENT_SESSION = randomUUID();
const UNVERIFIED_SESSION = randomUUID();
const client: RlsContext = {
  userId: ids.clientUser,
  orgId: null,
  surface: "client",
  sessionId: CLIENT_SESSION,
};
const stranger: RlsContext = { userId: ids.stranger, orgId: null, surface: "client" };
const adminSurface: RlsContext = { userId: ids.stranger, orgId: null, surface: "admin" };

/** Сколько строк каждой таблицы видно в контексте. */
function visible(ctx: RlsContext) {
  return withRlsContext(t.appDb, ctx, async (tx) => {
    const [c] = await tx.select({ n: count() }).from(contracts);
    const [i] = await tx.select({ n: count() }).from(installments);
    const [p] = await tx.select({ n: count() }).from(payments);
    return { contracts: c?.n, installments: i?.n, payments: p?.n };
  });
}

const contractOfA = (number: string) => ({
  orgId: ids.orgA,
  number,
  personId: ids.clientPerson,
  createdBy: ids.ownerB,
  tariffSnapshot: {},
  cashPrice: 100000n,
  downPayment: 0n,
  financedAmount: 100000n,
  markupAmount: 0n,
  totalPrice: 100000n,
  installmentsTotal: 100000n,
  termMonths: 3,
  paymentDay: 5,
  firstDueDate: "2026-12-05",
  remainingTotal: 100000n,
});

const clientPayment = (source: "client_report" | "merchant", status: "pending" | "confirmed") => ({
  orgId: ids.orgA,
  contractId: ids.contractA,
  amount: 710000n,
  paidOn: "2026-12-05",
  method: source === "merchant" ? ("cash" as const) : ("card_transfer" as const),
  source,
  status,
  idempotencyKey: randomUUID(),
});

describe("RLS: изоляция магазинов", () => {
  it("магазин B не видит договоры и графики магазина A", async () => {
    expect(await visible(businessB)).toEqual({ contracts: 0, installments: 0, payments: 0 });
  });

  it("магазин B не может писать в данные A", async () => {
    await expectPgError(
      withRlsContext(t.appDb, businessB, (tx) =>
        tx.insert(contracts).values(contractOfA("B-SPOOF")),
      ),
      "42501",
    );
  });

  it("магазин A видит свои 2 договора и их 12 платежей графика", async () => {
    const seen = await visible(businessA);
    expect(seen.contracts).toBe(2);
    expect(seen.installments).toBe(12);
  });
});

describe("RLS: покупатель", () => {
  it("покупатель видит свои договоры — только во входе, где подтвердил личность (D-079)", async () => {
    expect((await visible(client)).contracts).toBe(2);
    expect((await visible({ ...client, sessionId: UNVERIFIED_SESSION })).contracts).toBe(0);
    expect((await visible({ ...client, sessionId: null })).contracts).toBe(0);
  });

  it("платёж напрямую не пишет никто: ни покупатель, ни магазин — только функции базы (0015, Ш-5)", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.insert(payments).values(clientPayment("client_report", "pending")),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, businessA, (tx) =>
        tx.insert(payments).values(clientPayment("merchant", "confirmed")),
      ),
      "42501",
    );
  });

  it("покупатель не может сам подтвердить платёж", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.insert(payments).values(clientPayment("merchant", "confirmed")),
      ),
      "42501",
    );
  });

  it("посторонний пользователь ничего не видит", async () => {
    expect(await visible(stranger)).toEqual({ contracts: 0, installments: 0, payments: 0 });
  });
});

describe("RLS: контекст запроса", () => {
  it("без контекста запроса (забыли set_config) — пусто, а не всё", async () => {
    const plain = await t.appPool.query<{ c: number; i: number; p: number; tr: number }>(
      `select (select count(*)::int from contracts) as c, (select count(*)::int from installments) as i,
              (select count(*)::int from payments) as p, (select count(*)::int from tariffs) as tr`,
    );
    expect(plain.rows[0]).toEqual({ c: 0, i: 0, p: 0, tr: 0 });
    expect(await t.appDb.select().from(contracts)).toEqual([]);
  });

  it("контекст не протекает между запросами одного пула", async () => {
    const pool = createPool(t.appUrl, { max: 1 });
    const db = createDb(pool);
    try {
      const inside = await withRlsContext(db, businessA, async (tx) => {
        const [row] = await tx.select({ n: count() }).from(contracts);
        return row?.n;
      });
      expect(inside).toBe(2);
      // Тот же единственный connection пула, но уже вне транзакции с контекстом.
      const after = await pool.query<{ n: number; org: string | null; surface: string | null }>(
        `select (select count(*)::int from contracts) as n,
                current_setting('app.org_id', true) as org, current_setting('app.surface', true) as surface`,
      );
      expect(after.rows[0]?.n).toBe(0);
      expect(after.rows[0]?.org ?? "").toBe("");
      expect(after.rows[0]?.surface ?? "").toBe("");
      // Следующий запрос с другим контекстом видит только своё.
      const nextB = await withRlsContext(db, businessB, async (tx) => {
        const [row] = await tx.select({ n: count() }).from(contracts);
        return row?.n;
      });
      expect(nextB).toBe(0);
    } finally {
      await pool.end();
    }
  });

  it("после ошибки внутри транзакции контекст тоже сброшен", async () => {
    const pool = createPool(t.appUrl, { max: 1 });
    const db = createDb(pool);
    try {
      await expect(
        withRlsContext(db, businessA, async () => {
          throw new Error("сбой в маршруте");
        }),
      ).rejects.toThrow("сбой в маршруте");
      const after = await pool.query<{ n: number }>("select count(*)::int as n from contracts");
      expect(after.rows[0]?.n).toBe(0);
    } finally {
      await pool.end();
    }
  });

  it("параллельные запросы разных магазинов видят каждый своё", async () => {
    const countWithPause = (ctx: RlsContext) =>
      withRlsContext(t.appDb, ctx, async (tx) => {
        await tx.execute(sql`select pg_sleep(0.05)`);
        const [row] = await tx.select({ n: count() }).from(contracts);
        return row?.n;
      });
    const [a, b] = await Promise.all([countWithPause(businessA), countWithPause(businessB)]);
    expect([a, b]).toEqual([2, 0]);
  });

  it.each([
    ["неизвестная поверхность", { userId: ids.ownerA, orgId: ids.orgA, surface: "shop" }],
    ["userId не uuid", { userId: "1 or 1=1", orgId: null, surface: "client" }],
    ["orgId не uuid", { userId: ids.ownerA, orgId: "A", surface: "business" }],
  ])("неверный контекст отклоняется до запроса к базе: %s", async (_name, ctx) => {
    let called = false;
    await expect(
      withRlsContext(t.appDb, ctx as RlsContext, async () => {
        called = true;
      }),
    ).rejects.toThrow(/контекст/i);
    expect(called).toBe(false);
  });
});

describe("роль приложения", () => {
  it("API подключается ролью без BYPASSRLS, не суперпользователем и не владельцем таблиц", async () => {
    expect(await checkDbRole(t.appPool)).toEqual([]);
  });

  it("проверка роли замечает подключение владельцем-суперпользователем", async () => {
    const problems = await checkDbRole(t.adminPool);
    expect(problems.join("\n")).toMatch(/суперпользователь/);
    expect(problems.join("\n")).toMatch(/владеет таблицами/);
  });

  it("платёж нельзя удалить даже своему магазину — только сторно", async () => {
    await expectPgError(
      withRlsContext(t.appDb, businessA, (tx) => tx.delete(payments)),
      "42501",
    );
  });
});

describe("RLS: сотрудники и журнал магазина (ревью E0.4)", () => {
  beforeAll(async () => {
    await t.adminPool.query(
      "insert into contract_events (contract_id, org_id, type, payload) values ($1, $2, 'payment.confirmed', '{\"amount\":710000}')",
      [ids.contractA, ids.orgA],
    );
  });

  it("магазин B не видит сотрудников и журнал магазина A", async () => {
    const seen = await withRlsContext(t.appDb, businessB, async (tx) => {
      const members = await tx.execute(sql`select 1 from org_members where org_id = ${ids.orgA}`);
      const events = await tx.execute(sql`select 1 from contract_events`);
      return { members: members.rowCount, events: events.rowCount };
    });
    expect(seen).toEqual({ members: 0, events: 0 });
  });

  it("магазин A видит своих сотрудников и журнал своего договора", async () => {
    const seen = await withRlsContext(t.appDb, businessA, async (tx) => {
      const members = await tx.execute(sql`select 1 from org_members where org_id = ${ids.orgA}`);
      const events = await tx.execute(sql`select 1 from contract_events`);
      return { members: members.rowCount, events: events.rowCount };
    });
    expect(seen.members).toBeGreaterThan(0);
    expect(seen.events).toBeGreaterThan(0);
  });

  it("магазин B не может назначить себя владельцем магазина A", async () => {
    await expectPgError(
      withRlsContext(t.appDb, businessB, (tx) =>
        tx.execute(
          sql`insert into org_members (org_id, user_id, role, status) values (${ids.orgA}, ${ids.ownerB}, 'owner', 'active')`,
        ),
      ),
      "42501",
    );
  });

  it("человек видит свои места работы и до выбора магазина", async () => {
    const own = await withRlsContext(
      t.appDb,
      { userId: ids.ownerA, orgId: null, surface: "business" },
      (tx) => tx.execute<{ org_id: string }>(sql`select org_id from org_members`),
    );
    expect(own.rows).toEqual([{ org_id: ids.orgA }]);
  });
});

describe("RLS: покупатель и админка не пишут в договор (ревью E0.4)", () => {
  let disputeId: string;

  beforeAll(async () => {
    const { rows } = await t.adminPool.query<{ id: string }>(
      "insert into delinquency_disputes (contract_id, opened_by_user_id, reason) values ($1, $2, 'Синтетика') returning id",
      [ids.contractA, ids.clientUser],
    );
    disputeId = rows[0]?.id as string;
  });

  async function scheduleState() {
    const { rows } = await t.adminPool.query<{ paid: string; waived: string; n: number }>(
      "select sum(paid_amount)::text as paid, sum(waived_amount)::text as waived, count(*)::int as n from installments where contract_id = $1",
      [ids.contractA],
    );
    return rows[0];
  }

  it("покупатель не отмечает свой график оплаченным и не удаляет строки", async () => {
    const before = await scheduleState();
    // С 0015 у роли API нет прав на запись в график — отказ ещё до RLS.
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(sql`update installments set paid_amount = amount, status = 'paid'`),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(sql`delete from installments where seq = 6`),
      ),
      "42501",
    );
    expect(await scheduleState()).toEqual(before);
  });

  it("покупатель не добавляет строку графика", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(
          sql`insert into installments (contract_id, seq, version, due_date, amount) values (${ids.contractA}, 7, 2, '2030-01-01', 1)`,
        ),
      ),
      "42501",
    );
  });

  it("покупатель не записывает закупку мурабахи «товар получен»", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(sql`insert into murabaha_purchases (contract_id, supplier_name, purchase_price, paid_by_company,
                         purchased_at, goods_received_at, received_by_user_id)
                       values (${ids.contractA}, 'Подделка', 1, true, now() - interval '1 hour', now(), ${ids.clientUser})`),
      ),
      "42501",
    );
  });

  // Спор по отметке просрочки — фаза 2, функцией базы (D-085). С цикла 8 роль API
  // напрямую не пишет в delinquency_disputes никому (0031): ни закрыть, ни удалить,
  // ни открыть спор мимо функции нельзя.
  it("покупатель не закрывает и не удаляет спор о просрочке", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(
          sql`update delinquency_disputes set status = 'removed', resolved_at = now() where id = ${disputeId}`,
        ),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(sql`delete from delinquency_disputes where id = ${disputeId}`),
      ),
      "42501",
    );
  });

  it("спор напрямую не открывает никто — ни покупатель, ни чужой", async () => {
    const open = (ctx: RlsContext) =>
      withRlsContext(t.appDb, ctx, (tx) =>
        tx.execute(
          sql`insert into delinquency_disputes (contract_id, opened_by_user_id, reason) values (${ids.murabaha}, ${ctx.userId}, 'Синтетика')`,
        ),
      );
    await expectPgError(open(client), "42501");
    await expectPgError(open(stranger), "42501");
  });

  it("админка видит графики, но не списывает долг и не правит закупку мурабахи", async () => {
    const visible = await withRlsContext(t.appDb, adminSurface, async (tx) => {
      const [row] = await tx.select({ n: count() }).from(installments);
      return row?.n;
    });
    expect(visible).toBe(12);
    await expectPgError(
      withRlsContext(t.appDb, adminSurface, (tx) =>
        tx.execute(
          sql`update installments set waived_amount = amount - paid_amount, status = 'waived'`,
        ),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, adminSurface, (tx) =>
        tx.execute(sql`update murabaha_purchases set goods_received_at = now()`),
      ),
      "42501",
    );
  });

  it("админка не создаёт споры о просрочке", async () => {
    await expectPgError(
      withRlsContext(t.appDb, adminSurface, (tx) =>
        tx.execute(
          sql`insert into delinquency_disputes (contract_id, opened_by_user_id, reason) values (${ids.contractA}, ${ids.stranger}, 'Синтетика')`,
        ),
      ),
      "42501",
    );
  });
});

describe("Б-4, Б-5 (0018, разбор 2026-11-04-client-app-and-isolation)", () => {
  it("покупатель не читает магазины и тарифы напрямую — ни свои, ни чужие", async () => {
    const seen = await withRlsContext(t.appDb, client, async (tx) => ({
      orgs: (await tx.execute(sql`select inn, phone, settings from orgs`)).rowCount,
      tariffs: (await tx.execute(sql`select 1 from tariffs`)).rowCount,
    }));
    expect(seen).toEqual({ orgs: 0, tariffs: 0 });
  });

  it("сотрудник видит строку своего магазина, но не чужого", async () => {
    const seen = await withRlsContext(t.appDb, businessA, (tx) =>
      tx.execute<{ id: string }>(sql`select id from orgs`),
    );
    expect(seen.rows).toEqual([{ id: ids.orgA }]);
  });

  it("сотрудник не меняет состав и роли даже своего магазина (Б-5; с E1.8 — нет и права на запись)", async () => {
    await expectPgError(
      withRlsContext(t.appDb, businessA, (tx) =>
        tx.execute(sql`update org_members set role = 'owner' where org_id = ${ids.orgA}`),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, businessA, (tx) =>
        tx.execute(
          sql`insert into org_members (org_id, user_id, role, status) values (${ids.orgA}, ${ids.stranger}, 'owner', 'active')`,
        ),
      ),
      "42501",
    );
  });

  it("поручитель договор покупателя напрямую не видит — ни без согласия, ни после (D-120)", async () => {
    // Отдельный человек-поручитель: у постороннего из seedBase своей записи нет.
    const user = randomUUID();
    const person = randomUUID();
    await t.adminPool.query(`insert into users (id, phone) values ($1, '+79280000077')`, [user]);
    await t.adminPool.query(
      `insert into persons (id, user_id, last_name, first_name) values ($1, $2, 'Оздоев', 'Ислам')`,
      [person, user],
    );
    const session = randomUUID();
    await t.adminPool.query(
      `insert into sessions (id, user_id, app, refresh_token_hash, expires_at, identity_verified_at)
       values ($1, $2, 'client', 'synthetic-g', now() + interval '1 day', now())`,
      [session, user],
    );
    const asGuarantor: RlsContext = {
      userId: user,
      orgId: null,
      surface: "client",
      sessionId: session,
    };
    // В подписанный договор поручителя не вписать (0015) — триггеры на время подготовки выключены.
    const replica = async (q: string) => {
      const c = await t.adminPool.connect();
      try {
        await c.query("begin");
        await c.query("set local session_replication_role = replica");
        await c.query(q, [ids.contractA, person]);
        await c.query("commit");
      } finally {
        c.release();
      }
    };
    await replica(
      `insert into contract_guarantors (contract_id, person_id, status) values ($1, $2, 'paper')`,
    );
    expect((await visible(asGuarantor)).contracts).toBe(0);
    // Согласился в приложении — всё равно только функциями «Я поручитель» (0064).
    await replica(
      `update contract_guarantors set status = 'confirmed', confirmed_at = now(), consent_version = '0.1',
              document_sha256 = repeat('a', 64) where contract_id = $1 and person_id = $2`,
    );
    expect((await visible(asGuarantor)).contracts).toBe(0);
    await replica(`delete from contract_guarantors where contract_id = $1 and person_id = $2`);
  });

  it("покупатель не пишет файлы напрямую — только payment_claim", async () => {
    await expectPgError(
      withRlsContext(t.appDb, client, (tx) =>
        tx.execute(sql`insert into files (bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
                       values ('payments', 'x', 'image/png', 1, 'x', 'private', ${ids.clientUser}, ${ids.orgA})`),
      ),
      "42501",
    );
  });
});

describe("app_person(): подмена через временную схему (ревью E0.4)", () => {
  it("роли API временные таблицы запрещены", async () => {
    await expectPgError(
      withRlsContext(t.appDb, stranger, (tx) =>
        tx.execute(sql`create temp table persons (id uuid, user_id uuid)`),
      ),
      "42501",
    );
  });

  it("даже с правом на временные таблицы чужой договор через pg_temp.persons не открыть", async () => {
    await t.adminPool.query(`grant temporary on database ${t.name} to app_api`);
    try {
      const seen = await withRlsContext(t.appDb, stranger, async (tx) => {
        await tx.execute(sql`create temp table persons (id uuid, user_id uuid) on commit drop`);
        await tx.execute(
          sql`insert into pg_temp.persons values (${ids.clientPerson}, ${ids.stranger})`,
        );
        const [row] = await tx.select({ n: count() }).from(contracts);
        return row?.n;
      });
      expect(seen).toBe(0);
    } finally {
      await t.adminPool.query(`revoke temporary on database ${t.name} from app_api`);
    }
  });
});

describe("триггеры-стражи видят всю базу и под RLS магазина", () => {
  it("товар мурабахи принял сотрудник поставщика — отказ и в контексте магазина", async () => {
    // Посторонний работает и в магазине A, и у поставщика B. Под RLS магазина A
    // сотрудники B не видны — проверка триггера не должна от этого ослабнуть.
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $3, 'cashier', 'active'), ($2, $3, 'cashier', 'active');
       update contracts set goods_inspected_at = now() - interval '10 minutes' where id = $4;
       insert into murabaha_purchases (contract_id, supplier_name, supplier_org_id, purchase_price, paid_by_company,
         purchased_at, goods_received_at, received_by_user_id)
       values ($4, 'Мебель Магас', $2, 4599000, true, now() - interval '2 hours', now() - interval '1 hour', $3)`.replaceAll(
        /\$(\d)/g,
        (_m, n) =>
          ["", `'${ids.orgA}'`, `'${ids.orgB}'`, `'${ids.stranger}'`, `'${ids.murabaha}'`][
            Number(n)
          ] ?? "",
      ),
    );
    try {
      // Роль API договор напрямую не активирует (0015) — это делает функция
      // владельца схемы; триггер-страж и там видит всех сотрудников.
      await expectPgError(
        withRlsContext(t.appDb, businessA, (tx) =>
          tx
            .update(contracts)
            .set({ status: "active", activatedAt: new Date() })
            .where(eq(contracts.id, ids.murabaha)),
        ),
        "42501",
      );
      await expectPgError(
        t.adminPool.query(
          "update contracts set status = 'active', activated_at = now() where id = $1",
          [ids.murabaha],
        ),
        "P0001",
        "сотрудник поставщика",
      );
    } finally {
      await t.adminPool.query(
        `delete from murabaha_purchases where contract_id = $1;
         update contracts set goods_inspected_at = null where id = $1`.replaceAll(
          "$1",
          `'${ids.murabaha}'`,
        ),
      );
      await t.adminPool.query("delete from org_members where user_id = $1", [ids.stranger]);
    }
  });
});
