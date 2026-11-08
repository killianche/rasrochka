import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  createOutbox,
  memoryStorage,
  type OutboxEntry,
  type PaymentDraft,
  type SendOutcome,
} from "./outbox";

const draft = (over: Partial<PaymentDraft> = {}): PaymentDraft => ({
  contractId: "c1",
  number: "А-000004",
  clientName: "Евлоева З.",
  amountKop: 710_000,
  method: "cash",
  ...over,
});

let seq = 0;
const keys = () => `k-${++seq}`;
const clock = (start = Date.parse("2026-11-08T09:00:00Z")) => {
  let t = start;
  return { now: () => t, tick: (ms: number) => (t += ms) };
};

describe("очередь отправки", () => {
  it("платёж записан на телефоне до ответа «принято» — и переживает перезапуск", async () => {
    const storage = memoryStorage();
    const box = createOutbox({
      storage,
      send: async () => ({ type: "retry", code: "offline" }),
      newKey: keys,
    });
    await box.ready();
    const e = await box.add(draft(), { skewMs: 0 });
    expect(e.status).toBe("queued");
    expect(e.key).toMatch(/^k-/);
    const again = createOutbox({
      storage,
      send: async () => ({ type: "retry", code: "offline" }),
      newKey: keys,
    });
    await again.ready();
    expect(again.list().map((x) => x.key)).toEqual([e.key]);
  });

  it("время приёма — время телефона с поправкой на расхождение с сервером", async () => {
    const c = clock();
    const box = createOutbox({
      storage: memoryStorage(),
      send: async () => ({ type: "retry", code: "offline" }),
      newKey: keys,
      now: c.now,
    });
    await box.ready();
    const e = await box.add(draft(), { skewMs: 120_000 });
    expect(e.acceptedAt).toBe(new Date(c.now() + 120_000).toISOString());
    expect(e.deviceAt).toBe(new Date(c.now()).toISOString());
  });

  it("сеть появилась — платёж уходит с тем же ключом; повтор после потерянного ответа — тот же ключ", async () => {
    const sent: string[] = [];
    let lose = true;
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      send: async (e) => {
        sent.push(e.key);
        if (lose) {
          lose = false;
          return { type: "retry", code: "offline" }; // сервер принял, ответ не дошёл
        }
        return { type: "ok", paymentId: "p1", replay: true, similar: false };
      },
    });
    await box.ready();
    const e = await box.add(draft(), { skewMs: 0 });
    await box.flush();
    expect(box.get(e.key)?.status).toBe("queued");
    await box.flush();
    expect(sent).toEqual([e.key, e.key]);
    expect(box.get(e.key)).toMatchObject({ status: "sent", paymentId: "p1", attempts: 2 });
  });

  it("сервер отказал по делу — «не отправлено» с причиной, больше не шлём", async () => {
    let calls = 0;
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      send: async () => {
        calls++;
        return { type: "final", code: "contract.not_found", message: "Договора больше нет" };
      },
    });
    await box.ready();
    const e = await box.add(draft(), { skewMs: 0 });
    await box.flush();
    await box.flush();
    expect(calls).toBe(1);
    expect(box.get(e.key)).toMatchObject({
      status: "failed",
      reason: { code: "contract.not_found", message: "Договора больше нет" },
    });
  });

  it("вход истёк — очередь стоит и ждёт входа, ничего не теряется", async () => {
    let auth = false;
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      send: async () =>
        auth ? { type: "ok", paymentId: "p", replay: false, similar: false } : { type: "auth" },
    });
    await box.ready();
    await box.add(draft(), { skewMs: 0 });
    await box.add(draft({ contractId: "c2" }), { skewMs: 0 });
    const r = await box.flush();
    expect(r.needsSignIn).toBe(true);
    expect(box.pending()).toHaveLength(2);
    auth = true;
    await box.flush();
    expect(box.pending()).toHaveLength(0);
  });

  it("два flush одновременно — каждый платёж уходит один раз", async () => {
    const sent: string[] = [];
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      send: async (e) => {
        sent.push(e.key);
        await new Promise((r) => setTimeout(r, 5));
        return { type: "ok", paymentId: e.key, replay: false, similar: false };
      },
    });
    await box.ready();
    await box.add(draft(), { skewMs: 0 });
    await Promise.all([box.flush(), box.flush(), box.flush()]);
    expect(sent).toHaveLength(1);
  });

  it("«отправляется» после падения приложения — снова в очереди с тем же ключом", async () => {
    const storage = memoryStorage();
    const stuck: OutboxEntry = {
      key: "k-crash",
      ...draft(),
      acceptedAt: "2026-11-08T09:00:00.000Z",
      deviceAt: "2026-11-08T09:00:00.000Z",
      createdAt: "2026-11-08T09:00:00.000Z",
      status: "sending",
      attempts: 1,
    };
    await storage.save([stuck]);
    const box = createOutbox({
      storage,
      newKey: keys,
      send: async () => ({ type: "ok", paymentId: "p", replay: true, similar: false }),
    });
    await box.ready();
    expect(box.get("k-crash")?.status).toBe("queued");
  });

  it("лимиты без сети: сумма одной операции, всё ждущее, способ — только наличные", async () => {
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      send: async () => ({ type: "retry", code: "offline" }),
    });
    await box.ready();
    expect(box.check(draft({ amountKop: 6_000_000 }))).toBe("too_big");
    expect(box.check(draft({ method: "card_transfer" }))).toBe("method");
    for (let i = 0; i < 4; i++)
      await box.add(draft({ amountKop: 5_000_000, contractId: `c${i}` }), { skewMs: 0 });
    expect(box.check(draft({ amountKop: 100 }))).toBe("pending_full");
    expect(box.check(draft({ amountKop: 100 }), { online: true })).toBe(null);
  });

  it("отправленное держим недолго и убираем; отклонённое — пока не скрыли", async () => {
    const c = clock();
    const box = createOutbox({
      storage: memoryStorage(),
      newKey: keys,
      now: c.now,
      send: async (e) =>
        e.contractId === "bad"
          ? { type: "final", code: "x", message: "нет" }
          : { type: "ok", paymentId: "p", replay: false, similar: false },
    });
    await box.ready();
    await box.add(draft(), { skewMs: 0 });
    const bad = await box.add(draft({ contractId: "bad" }), { skewMs: 0 });
    await box.flush();
    c.tick(31 * 60_000);
    await box.prune();
    expect(box.list().map((x) => x.status)).toEqual(["failed"]);
    await box.dismiss(bad.key);
    expect(box.list()).toEqual([]);
  });

  it("выйти можно только с пустой очередью; clear стирает всё", async () => {
    const storage = memoryStorage();
    const box = createOutbox({
      storage,
      newKey: keys,
      send: async () => ({ type: "retry", code: "offline" }),
    });
    await box.ready();
    await box.add(draft(), { skewMs: 0 });
    expect(box.canSignOut()).toBe(false);
    await box.clear();
    expect(box.list()).toEqual([]);
    expect(await storage.load()).toEqual([]);
  });
});

// ---------------------------------------------------------------- свойства
//
// Модель сервера: платёж по ключу хранится один раз (как payment_accept с
// Idempotency-Key); ответ может потеряться после записи; сервер может отказать
// по делу (например, договора больше нет — ночной сброс демо). Сеть пропадает и
// появляется в любом порядке, приложение падает посреди отправки.
type Step =
  | { t: "add"; contract: number }
  | { t: "net"; up: boolean }
  | { t: "flush" }
  | { t: "crash" }
  | { t: "lose" }
  | { t: "down5xx" };

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ t: fc.constant("add" as const), contract: fc.integer({ min: 0, max: 3 }) }),
  fc.record({ t: fc.constant("net" as const), up: fc.boolean() }),
  fc.constant({ t: "flush" as const }),
  fc.constant({ t: "crash" as const }),
  fc.constant({ t: "lose" as const }),
  fc.constant({ t: "down5xx" as const }),
);

describe("свойство: каждый платёж доходит ровно один раз или стоит в «не отправлено» с причиной", () => {
  it("при любом порядке обрывов, повторов, падений и ответов сервера", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(stepArb, { maxLength: 40 }), async (steps) => {
        const storage = memoryStorage();
        const server = new Map<string, number>(); // ключ → сколько раз записан
        const gone = new Set(["c3"]); // этого договора на сервере нет
        let up = false;
        let loseNext = false;
        let fail5xx = false;
        let n = 0;
        const send = async (e: OutboxEntry): Promise<SendOutcome> => {
          if (!up) return { type: "retry", code: "offline" };
          if (fail5xx) {
            fail5xx = false;
            return { type: "retry", code: "unavailable" };
          }
          if (gone.has(e.contractId))
            return { type: "final", code: "contract.not_found", message: "Договора нет" };
          const replay = server.has(e.key);
          if (!replay) server.set(e.key, 1);
          if (loseNext) {
            loseNext = false;
            return { type: "retry", code: "offline" };
          }
          return { type: "ok", paymentId: `p-${e.key}`, replay, similar: false };
        };
        const make = () => createOutbox({ storage, send, newKey: () => `key-${++n}` });
        let box = make();
        await box.ready();
        const added: string[] = [];
        for (const s of steps) {
          if (s.t === "add")
            added.push((await box.add(draft({ contractId: `c${s.contract}` }), { skewMs: 0 })).key);
          else if (s.t === "net") up = s.up;
          else if (s.t === "flush") await box.flush();
          else if (s.t === "lose") loseNext = true;
          else if (s.t === "down5xx") fail5xx = true;
          else {
            box = make(); // приложение упало и запустилось заново
            await box.ready();
          }
        }
        // Сеть вернулась надолго: сколько угодно отправок.
        up = true;
        loseNext = false;
        fail5xx = false;
        for (let i = 0; i < 3; i++) await box.flush();
        for (const key of added) {
          const e = box.get(key);
          expect(e).toBeDefined();
          const times = server.get(key) ?? 0;
          expect(times).toBeLessThanOrEqual(1);
          if (e?.status === "sent") expect(times).toBe(1);
          else {
            expect(e?.status).toBe("failed");
            expect(e?.reason?.message).toBeTruthy();
            expect(times).toBe(0);
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});
