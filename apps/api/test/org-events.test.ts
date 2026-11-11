// Живое «Сегодня» (спринт 1.2): поток GET /v1/org/events. Сотрудник принял
// платёж — у открытого кабинета своего магазина приходит changed, у чужого
// магазина — ничего; в потоке нет id, сумм и имён; поток закрывается по сроку
// (bye) и при остановке сервера; лишние потоки одной сессии — 429; без входа
// — 401, покупателю — 403; обрыв LISTEN — gap и переподключение.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { parseOrgSignal } from "../src/events/org-events";
import { bearer, type CapturedCodes, login, startApp, switchOrg } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let base: string;
let flow: ReturnType<typeof contractFlow>;

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS, live: { streamMaxSec: 3, perSession: 2 } }));
  base = await app.listen({ port: 0, host: "127.0.0.1" });
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

interface Frame {
  event: string;
  data: Record<string, unknown>;
}

/** Открытый поток: кадры копятся, ждать можно конкретное событие. */
async function open(token: string) {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/v1/org/events`, {
    headers: bearer(token),
    signal: ctrl.signal,
  });
  const frames: Frame[] = [];
  let raw = "";
  let ended = false;
  const reading = (async () => {
    if (!res.ok || res.body === null) return;
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for await (const chunk of res.body) {
        const text = decoder.decode(chunk as Uint8Array, { stream: true });
        raw += text;
        buffer += text;
        let cut = buffer.indexOf("\n\n");
        while (cut >= 0) {
          const block = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const event = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (event && data) frames.push({ event, data: JSON.parse(data) });
          cut = buffer.indexOf("\n\n");
        }
      }
    } catch {
      // оборвали сами
    }
    ended = true;
  })();
  async function waitFor(event: string, timeoutMs = 4_000): Promise<Frame> {
    const until = Date.now() + timeoutMs;
    for (;;) {
      const found = frames.find((f) => f.event === event);
      if (found) return found;
      if (Date.now() > until) throw new Error(`нет события ${event}: ${JSON.stringify(frames)}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  }
  return {
    res,
    frames,
    raw: () => raw,
    ended: () => ended,
    waitFor,
    close: async () => {
      ctrl.abort();
      await reading;
    },
  };
}

describe("поток событий магазина", () => {
  it("платёж в своём магазине — changed без данных; чужому — ничего", async () => {
    const { owner, id } = await flow.activeContract();
    const cashier = await flow.member(owner.orgId, "cashier");
    const other = await flow.activeContract();

    const mine = await open(owner.orgToken);
    const foreign = await open(other.owner.orgToken);
    expect(mine.res.status).toBe(200);
    expect(mine.res.headers.get("content-type")).toContain("text/event-stream");
    await mine.waitFor("ready");
    await foreign.waitFor("ready");

    const paid = await flow.call(
      cashier.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { method: "cash", amountKop: 100_000 },
      { "idempotency-key": crypto.randomUUID() },
    );
    expect(paid.statusCode, paid.body).toBe(200);

    const signal = await mine.waitFor("changed");
    expect(signal.data).toEqual({});
    // В потоке ничего о данных: ни id договора, ни суммы, ни имени клиента.
    expect(mine.raw()).not.toMatch(new RegExp(`${id}|100000|Аушев|Мурад`));
    // Один платёж (платёж + пересчёт договора) — один кадр, а не по сигналу на строку.
    await new Promise((r) => setTimeout(r, 600));
    expect(mine.frames.filter((f) => f.event === "changed")).toHaveLength(1);
    expect(foreign.frames.filter((f) => f.event === "changed")).toEqual([]);

    await mine.close();
    await foreign.close();
  });

  it("поток закрывается по сроку событием bye — кабинет переподключится и пройдёт вход заново", async () => {
    const { owner } = await flow.activeContract();
    const s = await open(owner.orgToken);
    const ready = await s.waitFor("ready");
    // Срок с разбросом 80–100 %: кабинеты не переподключаются разом.
    expect(ready.data.maxSec).toBeGreaterThanOrEqual(3 * 0.8);
    expect(ready.data.maxSec).toBeLessThanOrEqual(3);
    await s.waitFor("bye", 5_000);
    for (let i = 0; i < 50 && !s.ended(); i++) await new Promise((r) => setTimeout(r, 20));
    expect(s.ended()).toBe(true);
  }, 10_000);

  it("лишний поток одной сессии — 429; закрыли один — снова можно", async () => {
    const { owner } = await flow.activeContract();
    const a = await open(owner.orgToken);
    const b = await open(owner.orgToken);
    await a.waitFor("ready");
    await b.waitFor("ready");
    const c = await open(owner.orgToken);
    expect(c.res.status).toBe(429);
    expect(c.res.headers.get("retry-after")).toBe("30");
    await a.close();
    // Сервер узнаёт об уходе клиента по закрытию сокета.
    let d = await open(owner.orgToken);
    for (let i = 0; i < 20 && d.res.status === 429; i++) {
      await new Promise((r) => setTimeout(r, 50));
      d = await open(owner.orgToken);
    }
    expect(d.res.status).toBe(200);
    await b.close();
    await d.close();
  });

  it("связь API с базой оборвалась — gap, потом переподключение и сигналы снова идут", async () => {
    const { owner, id } = await flow.activeContract();
    const s = await open(owner.orgToken);
    await s.waitFor("ready");
    // Обрываем подключение LISTEN со стороны базы.
    const killed = await t.adminPool.query<{ pid: number }>(
      `select pid from pg_stat_activity
        where query ilike 'listen org_events%' and pg_terminate_backend(pid)`,
    );
    expect(killed.rowCount).toBeGreaterThan(0);
    const old = killed.rows.map((r) => r.pid);
    await s.waitFor("gap");
    // Пауза перед повтором — 1 с (LIVE.retryMs[0]); ждём, пока LISTEN вернётся.
    for (let i = 0; i < 60; i++) {
      const { rows } = await t.adminPool.query(
        "select 1 from pg_stat_activity where query ilike 'listen org_events%' and pid <> all($1)",
        [old],
      );
      if (rows.length > 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const paid = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { method: "cash", amountKop: 100_000 },
      { "idempotency-key": crypto.randomUUID() },
    );
    expect(paid.statusCode, paid.body).toBe(200);
    await s.waitFor("changed");
    await s.close();
  });

  it("без входа — 401, покупателю — 403", async () => {
    const anon = await fetch(`${base}/v1/org/events`);
    expect(anon.status).toBe(401);
    const buyer = await login(app, codes, "client");
    const res = await fetch(`${base}/v1/org/events`, { headers: bearer(buyer.accessToken) });
    expect(res.status).toBe(403);
  });
});

it("остановка сервера закрывает открытые потоки сразу, а не по их сроку", async () => {
  const own = await startApp(t, { env: KEYS, live: { streamMaxSec: 120 } });
  const url = await own.app.listen({ port: 0, host: "127.0.0.1" });
  const owner = await login(own.app, own.codes);
  const created = await own.app.inject({
    method: "POST",
    url: "/v1/orgs",
    headers: bearer(owner.accessToken),
    payload: { kind: "store", name: "Магазин для остановки" },
  });
  const orgId = created.json<{ org: { id: string } }>().org.id;
  const token = await switchOrg(own.app, owner, orgId);
  const res = await fetch(`${url}/v1/org/events`, { headers: bearer(token) });
  expect(res.status).toBe(200);
  const reader = res.body?.getReader();
  await reader?.read();
  const started = Date.now();
  await own.app.close();
  expect(Date.now() - started).toBeLessThan(2_000);
  await reader?.cancel().catch(() => undefined);
});

describe("разбор сигнала базы", () => {
  const org = "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE";

  it("id магазина (регистр uuid не важен)", () => {
    expect(parseOrgSignal(org)).toBe(org.toLowerCase());
  });

  it("чужой формат — null, без исключения", () => {
    for (const payload of [undefined, "", "not uuid", "{}", `${org} `, `x${org}`]) {
      expect(parseOrgSignal(payload)).toBeNull();
    }
  });
});
