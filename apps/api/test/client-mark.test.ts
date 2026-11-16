// Буква клиента и «Не оформлять» (цикл 10, D-090, D-091): буква — по договорам
// своего магазина (D-088); отметку ставит и снимает только владелец, с причиной,
// с записью в журнал; читает только кабинет своего магазина (RLS 0041); запись
// мимо функций невозможна; покупатель не видит отметку ни в одном ответе API;
// новый договор такому клиенту — только владелец с причиной (проверка в базе).
import { businessToday } from "@rasrochka/rules";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, startApp } from "./support/business";
import { contractFlow, nextFifth } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const q = async <T = Record<string, unknown>>(text: string, values: unknown[] = []) =>
  (await t.adminPool.query(text, values)).rows as T[];

async function raw(sqlText: string, values: unknown[]) {
  const c = await t.adminPool.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(sqlText, values);
  } finally {
    await c.query("set session_replication_role = origin");
    c.release();
  }
}

/** Первая строка графика просрочена на `days` дней. */
async function overdueBy(id: string, days: number) {
  const [first] = await q<{ due: string }>(
    "select due_date::text as due from installments where contract_id = $1 and is_active order by seq limit 1",
    [id],
  );
  const shift =
    Math.round((Date.parse(first?.due ?? "") - Date.parse(businessToday())) / 86_400_000) + days;
  await raw("update installments set due_date = due_date - $2::int where contract_id = $1", [
    id,
    shift,
  ]);
  await q("select public.app_contract_recalc($1)", [id]);
}

/** Тексты всех ответов покупателю подряд — для поиска следов отметки. */
async function buyerTexts(token: string, contractId: string) {
  const urls = [
    "/v1/me/contracts",
    `/v1/me/contracts/${contractId}`,
    "/v1/me/payments",
    "/v1/me/marks",
  ];
  const out: string[] = [];
  for (const url of urls) {
    const res = await flow.call(token, "GET", url);
    out.push(res.body);
  }
  return out.join("\n");
}

describe("буква покупателя", () => {
  it("новый покупатель — Н; договор без наступивших платежей — тоже Н", async () => {
    const c = await flow.activeContract();
    const res = await flow.call(c.owner.orgToken, "GET", `/v1/org/clients/${c.personId}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().mark).toMatchObject({ letter: "N", stop: null });
  });

  it("просрочка 15 дней — Б, больше 30 — В; в списке, карточке договора и «Сегодня» одно и то же", async () => {
    const c = await flow.activeContract();
    await overdueBy(c.id, 15 + 3);
    const card = await flow.call(c.owner.orgToken, "GET", `/v1/org/clients/${c.personId}`);
    expect(card.json().mark.letter).toBe("B");
    expect(card.json().mark.reasons[0]).toBe("Сейчас просрочка 15 дн.");
    await overdueBy(c.id, 40 + 3);
    const [cardAgain, list, contract, today] = await Promise.all([
      flow.call(c.owner.orgToken, "GET", `/v1/org/clients/${c.personId}`),
      flow.call(c.owner.orgToken, "GET", "/v1/org/clients"),
      flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`),
      flow.call(c.owner.orgToken, "GET", "/v1/org/today"),
    ]);
    expect(cardAgain.json().mark.letter).toBe("V");
    expect(list.json().items[0].mark.letter).toBe("V");
    expect(list.json().letters).toMatchObject({ V: 1, stop: 0 });
    expect(contract.json().client.mark.letter).toBe("V");
    expect(today.json().overdue[0].client.mark.letter).toBe("V");
  });

  it("платёж в срок — А; опоздание считается по дню платежа, а не по дню записи", async () => {
    const c = await flow.activeContract();
    await overdueBy(c.id, 0);
    const card = await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`);
    const first = card.json().schedule[0];
    const paid = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/payments`,
      { amountKop: first.amountKop, method: "cash" },
      { "idempotency-key": crypto.randomUUID() },
    );
    expect(paid.statusCode, paid.body).toBe(200);
    const res = await flow.call(c.owner.orgToken, "GET", `/v1/org/clients/${c.personId}`);
    expect(res.json().mark.letter).toBe("A");
    expect(res.json().history).toEqual([{ dueDate: first.dueDate, lateDays: 0, settled: true }]);
    const after = await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`);
    expect(after.json().schedule[0]).toMatchObject({
      lateDays: 0,
      moved: false,
      paidOn: expect.any(String),
    });
  });

  it("фильтр и сортировка списка по букве", async () => {
    const c = await flow.activeContract();
    await overdueBy(c.id, 40 + 3);
    const onlyV = await flow.call(c.owner.orgToken, "GET", "/v1/org/clients?letter=V");
    expect(onlyV.json().items.map((i: { id: string }) => i.id)).toEqual([c.personId]);
    const onlyA = await flow.call(c.owner.orgToken, "GET", "/v1/org/clients?letter=A");
    expect(onlyA.json().items).toEqual([]);
    expect(onlyA.json().total).toBe(0);
  });
});

describe("«Не оформлять»", () => {
  it("ставит только владелец, с причиной; «Другое» — с комментарием; запись в журнал", async () => {
    const c = await flow.activeContract();
    const seller = await flow.member(c.owner.orgId, "manager");
    const byManager = await flow.call(
      seller.orgToken,
      "PUT",
      `/v1/org/clients/${c.personId}/stop`,
      {
        reason: "unpaid",
      },
    );
    expect(byManager.statusCode).toBe(403);
    const noComment = await flow.call(
      c.owner.orgToken,
      "PUT",
      `/v1/org/clients/${c.personId}/stop`,
      { reason: "other" },
    );
    expect(noComment.statusCode).toBe(400);
    const ok = await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "fraud",
      comment: "Принёс чужой паспорт 3 ноября",
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().mark.stop).toMatchObject({ reason: "fraud" });
    // Продавец видит отметку (сотрудник этого магазина), но снять не может.
    const seen = await flow.call(seller.orgToken, "GET", `/v1/org/clients/${c.personId}`);
    expect(seen.json().mark.stop).toMatchObject({ reason: "fraud" });
    const clearByManager = await flow.call(
      seller.orgToken,
      "DELETE",
      `/v1/org/clients/${c.personId}/stop`,
    );
    expect(clearByManager.statusCode).toBe(403);
    const audit = await q<{ action: string; meta: { reason: string } }>(
      "select action, meta from audit_log where entity = 'person' and entity_id = $1 order by id",
      [c.personId],
    );
    expect(audit.filter((a) => a.action === "client.stop_set")).toHaveLength(1);
    // В журнал — код причины, не комментарий (в нём бывают личные подробности).
    expect(JSON.stringify(audit)).not.toContain("чужой паспорт");
    const clear = await flow.call(c.owner.orgToken, "DELETE", `/v1/org/clients/${c.personId}/stop`);
    expect(clear.json().mark.stop).toBeNull();
  });

  it("другой магазин отметку не видит — ни в API, ни прямым запросом (RLS)", async () => {
    const c = await flow.activeContract();
    await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "conduct",
    });
    const other = await flow.activeContract();
    // Тот же человек — клиент второго магазина.
    await q("insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)", [
      other.owner.orgId,
      c.personId,
      c.phone,
    ]);
    const res = await flow.call(other.owner.orgToken, "GET", `/v1/org/clients/${c.personId}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().mark.stop).toBeNull();
    // Прямо под ролью API с контекстом чужого магазина: строк нет.
    const client: pg.PoolClient = await t.appPool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('app.surface', 'business', true), set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)",
        [other.owner.orgId, other.owner.userId],
      );
      const { rows } = await client.query("select * from org_client_stops");
      expect(rows).toEqual([]);
      // Тот же запрос из своего магазина отметку видит — политика не пустая.
      await client.query(
        "select set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)",
        [c.owner.orgId, c.owner.userId],
      );
      const own = await client.query("select reason from org_client_stops");
      expect(own.rows).toEqual([{ reason: "conduct" }]);
      // Покупателю (поверхность client) — ничего.
      await client.query("select set_config('app.surface', 'client', true)");
      expect((await client.query("select * from org_client_stops")).rows).toEqual([]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("запись мимо функций невозможна даже владельцем схемы", async () => {
    const c = await flow.activeContract();
    await expectPgError(
      q("insert into org_client_stops (org_id, person_id, reason) values ($1, $2, 'other')", [
        c.owner.orgId,
        c.personId,
      ]),
      "RSS04",
    );
  });

  it("покупатель не видит отметку ни в одном своём ответе", async () => {
    const c = await flow.activeContract();
    await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "fraud",
      comment: "ОТМЕТКА-ДЛЯ-ТЕСТА",
    });
    const buyer = await flow.buyerLogin(c.personId, c.phone);
    const text = await buyerTexts(buyer, c.id);
    for (const leak of ["ОТМЕТКА-ДЛЯ-ТЕСТА", "fraud", '"stop"', "Не оформлять"]) {
      expect(text).not.toContain(leak);
    }
    const marks = await flow.call(buyer, "GET", "/v1/me/marks");
    expect(marks.statusCode, marks.body).toBe(200);
    expect(marks.json().items).toHaveLength(1);
    expect(Object.keys(marks.json().items[0]).sort()).toEqual([
      "letter",
      "orgId",
      "orgName",
      "reasons",
    ]);
  });

  it("новый договор такому покупателю: менеджеру — отказ; владельцу — только с причиной, причина в журнале", async () => {
    const c = await flow.activeContract();
    await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "unpaid",
    });
    const tariffs = await flow.call(c.owner.orgToken, "GET", "/v1/org/tariffs");
    const tariffId = tariffs.json().items[0].id as string;
    const body = {
      personId: c.personId,
      tariffId,
      items: [{ name: "Чайник", qty: 1, unitPriceKop: 300_000 }],
      termMonths: 3,
      downKop: 100_000,
      firstDueDate: nextFifth(),
      clauses: [],
    };
    const manager = await flow.member(c.owner.orgId, "manager");
    const byManager = await flow.call(manager.orgToken, "POST", "/v1/org/contracts", {
      ...body,
      overrideReason: "Очень просил",
    });
    expect(byManager.statusCode).toBe(409);
    expect(byManager.json().error.code).toBe("contract.client_stop");
    const noReason = await flow.call(c.owner.orgToken, "POST", "/v1/org/contracts", body);
    expect(noReason.statusCode).toBe(409);
    const ok = await flow.call(c.owner.orgToken, "POST", "/v1/org/contracts", {
      ...body,
      overrideReason: "Погасил старый долг, договорились",
    });
    expect(ok.statusCode, ok.body).toBe(201);
    const events = await q<{ type: string; payload: { reason: string } }>(
      "select type, payload from contract_events where contract_id = $1",
      [ok.json().id],
    );
    expect(events.find((e) => e.type === "contract.stop_override")?.payload.reason).toBe(
      "Погасил старый долг, договорились",
    );
  });

  it("черновик создан до отметки — подписать без права нельзя (страж на смену статуса)", async () => {
    const c = await flow.activeContract();
    const tariffs = await flow.call(c.owner.orgToken, "GET", "/v1/org/tariffs");
    const draft = await flow.call(c.owner.orgToken, "POST", "/v1/org/contracts", {
      personId: c.personId,
      tariffId: tariffs.json().items[0].id,
      items: [{ name: "Чайник", qty: 1, unitPriceKop: 300_000 }],
      termMonths: 3,
      downKop: 100_000,
      firstDueDate: nextFifth(),
      clauses: [],
    });
    expect(draft.statusCode, draft.body).toBe(201);
    await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "unpaid",
    });
    const manager = await flow.member(c.owner.orgId, "manager");
    const id = draft.json().id as string;
    await flow.call(manager.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`);
    const sign = await flow.call(manager.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
    expect(sign.statusCode, sign.body).toBe(409);
    expect(sign.json().error.code).toBe("contract.client_stop");
  });

  it("админка платформы отметку не видит и в журнале аудита", async () => {
    const c = await flow.activeContract();
    await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "fraud",
    });
    const client: pg.PoolClient = await t.appPool.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('app.surface', 'admin', true)");
      const { rows } = await client.query(
        "select action from audit_log where action like 'client.stop%'",
      );
      expect(rows).toEqual([]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
