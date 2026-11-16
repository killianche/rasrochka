// Push магазину о новой заявке (E3.12, D-131, 0074): кому — только тем, кто
// вправе разбирать заявки своего магазина; повтор того же покупателя не будит;
// настройка «Новые заявки» и тихие часы соблюдаются; в payload и в push нет
// телефона; разобранная или отменённая до отправки заявка не будит; мёртвый
// токен стирается; вышедший из приложения телефон push не получает.
import { randomUUID } from "node:crypto";
import { businessHref, canOrg, NOTIFICATIONS, ORG_ROLES } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { sqlState } from "../src/db/sql-state";
import type { PushDelivery, PushProvider, PushSender, PushTarget } from "../src/notify/push/sender";
import type { PushMessage } from "../src/notify/push/types";
import { bearer, type CapturedCodes, login, ownerWithStore, startApp } from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

/** Отправитель для тестов: запоминает push; токены из `dead` — «мёртвые». */
class RecordingSender implements PushSender {
  readonly name = "test";
  sent: { target: PushTarget; message: PushMessage }[] = [];
  dead = new Set<string>();
  /** Провайдер «не отвечает»: push остаётся в очереди на повтор. */
  hold = false;
  supports(provider: PushProvider): boolean {
    return provider === "apns" || provider === "fcm";
  }
  async send(target: PushTarget, message: PushMessage): Promise<PushDelivery> {
    if (this.hold) return { ok: false, gone: false, error: "нет ответа" };
    if (this.dead.has(target.token)) return { ok: false, gone: true, error: "Unregistered" };
    this.sent.push({ target, message });
    return { ok: true, gone: false };
  }
}

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
const sender = new RecordingSender();

type Store = Awaited<ReturnType<typeof ownerWithStore>>;
type Staff = { userId: string; orgToken: string };

async function activeStore(name: string): Promise<Store> {
  const s = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [s.orgId],
  );
  const tariff = await flow.call(s.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  return s;
}

async function product(s: Store, title: string): Promise<string> {
  const res = await flow.call(s.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 4_599_000,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

/** Заявка покупателя: с товара или (storeId) с витрины магазина. */
async function request(
  token: string,
  target: { productId: string } | { storeId: string },
): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/v1/buyer/requests",
    headers: { ...bearer(token), "idempotency-key": randomUUID() },
    payload: {
      termMonths: "productId" in target ? 6 : null,
      downKind: "none",
      downKop: null,
      phone: "+79281234567",
      comment: "Позвоните после обеда",
      ...target,
    },
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().id as string;
}

/** Телефон приложения магазина у сотрудника (сессия запоминает устройство). */
async function device(s: Staff, provider: "apns" | "fcm", token = randomUUID()) {
  const res = await app.inject({
    method: "POST",
    url: "/v1/me/devices",
    headers: bearer(s.orgToken),
    payload: {
      provider,
      token,
      app: "business",
      platform: provider === "apns" ? "ios" : "android",
    },
  });
  expect(res.statusCode, res.body).toBe(200);
  return token;
}

type Row = { user_id: string; status: string; payload: unknown; error: string | null };

const pushesOf = async (requestId: string): Promise<Row[]> =>
  (
    await t.adminPool.query<Row>(
      `select user_id, status, payload, error from notifications
        where code = 'application.new' and payload ->> 'requestId' = $1 order by user_id`,
      [requestId],
    )
  ).rows;

/** Тихие часы в тестах не ждём: всё отложенное — «созрело». */
const ripen = () =>
  t.adminPool.query(
    `update notifications set scheduled_for = now() where channel = 'push' and status = 'queued'`,
  );

async function deliver() {
  await ripen();
  await app.pushDispatcher.drain();
}

let store: Store;
let rival: Store;
let staff: Record<"manager" | "cashier" | "viewer", Staff>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { push: sender }));
  flow = contractFlow(app, codes, t);
  store = await activeStore("Мебель Магас");
  rival = await activeStore("Электроника Назрань");
  staff = {
    manager: await flow.member(store.orgId, "manager"),
    cashier: await flow.member(store.orgId, "cashier"),
    viewer: await flow.member(store.orgId, "viewer"),
  };
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

beforeEach(async () => {
  // Каждый тест — с пустой очередью: прошлые push не мешают повторам и подсчётам.
  await deliver();
  sender.sent = [];
  sender.dead.clear();
  sender.hold = false;
});

describe("кому", () => {
  it("всем, у кого requests.handle в магазине заявки; наблюдателю, отключённому и чужому — нет", async () => {
    const disabled = await flow.member(store.orgId, "cashier");
    await t.adminPool.query(
      `update org_members set status = 'disabled' where org_id = $1 and user_id = $2`,
      [store.orgId, disabled.userId],
    );
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, {
      productId: await product(store, "Диван «Мадрид»"),
    });
    const who = (await pushesOf(id)).map((r) => r.user_id).sort();
    const roles = {
      owner: store.userId,
      ...Object.fromEntries(Object.entries(staff).map(([role, s]) => [role, s.userId])),
    } as Record<(typeof ORG_ROLES)[number], string>;
    const want = ORG_ROLES.filter((role) => canOrg(role, "requests.handle")).map((r) => roles[r]);
    expect(who).toEqual([...want].sort());
    expect(who).not.toContain(staff.viewer.userId);
    expect(who).not.toContain(disabled.userId);
    expect(who).not.toContain(rival.userId);
    // Заявка с витрины магазина — тоже.
    const other = await login(app, codes, "client");
    const fromStore = await request(other.accessToken, { storeId: store.orgId });
    expect((await pushesOf(fromStore)).length).toBe(want.length);
  });

  it("в payload — только id заявки; push — без телефона, касание ведёт на заявку", async () => {
    const owner = { userId: store.userId, orgToken: store.orgToken };
    const iphone = await device(owner, "apns");
    const android = await device(staff.cashier, "fcm");
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Шкаф «Нова»") });
    for (const row of await pushesOf(id)) expect(row.payload).toEqual({ requestId: id });
    await deliver();
    const mine = sender.sent.filter((s) => s.message.data.requestId === id);
    expect(mine.map((s) => s.target.token).sort()).toEqual([iphone, android].sort());
    for (const s of mine) {
      expect(s.target.app).toBe("business");
      expect(s.message.title).toBe("Новая заявка");
      expect(s.message.body).toBe("Шкаф «Нова» · Покупатель с витрины");
      expect(s.message.data).toEqual({
        type: "application.new",
        requestId: id,
        orgId: store.orgId,
        path: businessHref("request", { id }),
      });
      const all = JSON.stringify(s.message);
      expect(all).not.toContain("9281234567");
      expect(all).not.toContain("Позвоните");
    }
    const sent = (await pushesOf(id)).filter((r) => r.status === "sent").map((r) => r.user_id);
    expect(sent.sort()).toEqual([store.userId, staff.cashier.userId].sort());
    // У менеджера нет телефона с приложением — снято, а не висит в очереди.
    const manager = (await pushesOf(id)).find((r) => r.user_id === staff.manager.userId);
    expect(manager).toMatchObject({ status: "cancelled", error: "no_device" });
  });

  it("имя — только покупателя магазина, коротко (D-111)", async () => {
    await device({ userId: store.userId, orgToken: store.orgToken }, "apns");
    const buyer = await login(app, codes, "client");
    const { rows } = await t.adminPool.query<{ id: string }>(
      `insert into persons (user_id, last_name, first_name) values ($1, 'Ахильгова', 'Мадина') returning id`,
      [buyer.userId],
    );
    await t.adminPool.query("insert into org_clients (org_id, person_id) values ($1, $2)", [
      store.orgId,
      rows[0]?.id,
    ]);
    const id = await request(buyer.accessToken, { storeId: store.orgId });
    await deliver();
    const push = sender.sent.find((s) => s.message.data.requestId === id);
    expect(push?.message.body).toBe("С витрины магазина · Мадина А.");
    expect(JSON.stringify(push?.message)).not.toContain("Ахильгова");
  });
});

describe("не спамить", () => {
  it(`повторная заявка того же покупателя за ${NOTIFICATIONS.sameBuyerHours} ч не будит; другого — будит`, async () => {
    const buyer = await login(app, codes, "client");
    const first = await request(buyer.accessToken, {
      productId: await product(store, "Стул «Р1»"),
    });
    const n = (await pushesOf(first)).length;
    expect(n).toBeGreaterThan(0);
    const second = await request(buyer.accessToken, {
      productId: await product(store, "Стул «Р2»"),
    });
    expect(await pushesOf(second)).toEqual([]);
    // Тот же покупатель в другой магазин — будит тот магазин.
    const elsewhere = await request(buyer.accessToken, {
      productId: await product(rival, "Тостер"),
    });
    expect((await pushesOf(elsewhere)).map((r) => r.user_id)).toEqual([rival.userId]);
    const other = await login(app, codes, "client");
    const third = await request(other.accessToken, {
      productId: await product(store, "Стул «Р3»"),
    });
    expect((await pushesOf(third)).length).toBe(n);
    // Окно прошло — снова будит.
    await t.adminPool.query(
      `update notifications set created_at = now() - make_interval(hours => $2::int + 1)
        where payload ->> 'requestId' = $1`,
      [first, NOTIFICATIONS.sameBuyerHours],
    );
    const later = await request(buyer.accessToken, {
      productId: await product(store, "Стул «Р4»"),
    });
    expect((await pushesOf(later)).length).toBe(n);
  });

  it("настройка «Новые заявки» выключена — push нет; выключил, пока ждал, — снят", async () => {
    const off = await flow.call(
      staff.manager.orgToken,
      "PUT",
      "/v1/me/notification-prefs/application.new",
      {
        enabled: false,
      },
    );
    expect(off.statusCode, off.body).toBe(200);
    const prefs = await flow.call(staff.manager.orgToken, "GET", "/v1/me/notification-prefs");
    expect(prefs.json()).toEqual({
      items: [
        { code: "application.new", enabled: false },
        { code: "digest.daily", enabled: true },
      ],
    });
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Кресло") });
    expect((await pushesOf(id)).map((r) => r.user_id)).not.toContain(staff.manager.userId);
    const on = await flow.call(
      staff.manager.orgToken,
      "PUT",
      "/v1/me/notification-prefs/application.new",
      {
        enabled: true,
      },
    );
    expect(on.json()).toEqual({ code: "application.new", enabled: true });

    // Push в очереди (тихие часы), потом кассир выключил — не уходит.
    await device(staff.cashier, "fcm");
    sender.hold = true;
    const b2 = await login(app, codes, "client");
    const id2 = await request(b2.accessToken, { productId: await product(store, "Пуф") });
    await flow.call(staff.cashier.orgToken, "PUT", "/v1/me/notification-prefs/application.new", {
      enabled: false,
    });
    await app.pushDispatcher.drain();
    sender.hold = false;
    await deliver();
    expect(
      sender.sent.filter((s) => s.message.data.requestId === id2 && s.target.provider === "fcm"),
    ).toEqual([]);
    const row = (await pushesOf(id2)).find((r) => r.user_id === staff.cashier.userId);
    expect(row).toMatchObject({ status: "cancelled", error: "muted" });
    await flow.call(staff.cashier.orgToken, "PUT", "/v1/me/notification-prefs/application.new", {
      enabled: true,
    });
  });

  it("неизвестная настройка — 400", async () => {
    const res = await flow.call(
      store.orgToken,
      "PUT",
      "/v1/me/notification-prefs/guarantor.overdue",
      {
        enabled: false,
      },
    );
    expect(res.statusCode).toBe(400);
  });
});

describe("тихие часы", () => {
  it(`с ${NOTIFICATIONS.quiet.fromHour}:00 до ${NOTIFICATIONS.quiet.toHour}:00 по Москве — на утро`, async () => {
    const at = async (moment: string) =>
      (
        await t.adminPool.query<{ v: Date }>(`select app_notify_at($1::timestamptz) as v`, [moment])
      ).rows[0]?.v.toISOString();
    expect(await at("2026-11-14T22:30:00+03:00")).toBe("2026-11-15T06:00:00.000Z");
    expect(await at("2026-11-15T03:10:00+03:00")).toBe("2026-11-15T06:00:00.000Z");
    expect(await at("2026-11-14T08:59:00+03:00")).toBe("2026-11-14T06:00:00.000Z");
    expect(await at("2026-11-14T12:00:00+03:00")).toBe("2026-11-14T09:00:00.000Z");
    expect(await at("2026-11-14T20:59:00+03:00")).toBe("2026-11-14T17:59:00.000Z");
    // Очередь ставит время по тому же правилу.
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Лампа") });
    const { rows } = await t.adminPool.query<{ ok: boolean }>(
      `select bool_and(scheduled_for = app_notify_at(created_at)) as ok from notifications
        where payload ->> 'requestId' = $1`,
      [id],
    );
    expect(rows[0]?.ok).toBe(true);
  });
});

describe("перед отправкой", () => {
  it("заявку уже разобрали или покупатель отменил — push снят", async () => {
    await device({ userId: store.userId, orgToken: store.orgToken }, "apns");
    // Как в тихие часы: push ждёт в очереди, пока магазин разбирает заявку.
    sender.hold = true;
    const b1 = await login(app, codes, "client");
    const handled = await request(b1.accessToken, { productId: await product(store, "Полка") });
    const st = await flow.call(store.orgToken, "PUT", `/v1/org/requests/${handled}/status`, {
      status: "contacted",
      reason: null,
    });
    expect(st.statusCode, st.body).toBe(200);
    const b2 = await login(app, codes, "client");
    const cancelled = await request(b2.accessToken, { productId: await product(store, "Тумба") });
    const c = await app.inject({
      method: "POST",
      url: `/v1/buyer/requests/${cancelled}/cancel`,
      headers: bearer(b2.accessToken),
      payload: { reason: null },
    });
    expect(c.statusCode, c.body).toBe(200);
    await app.pushDispatcher.drain();
    sender.hold = false;
    await deliver();
    const ids = new Set([handled, cancelled]);
    expect(sender.sent.filter((s) => ids.has(s.message.data.requestId ?? ""))).toEqual([]);
    for (const id of ids) {
      for (const row of await pushesOf(id)) expect(row).toMatchObject({ status: "cancelled" });
    }
  });

  it(`старше ${NOTIFICATIONS.staleHours} ч — не шлём`, async () => {
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Коврик") });
    await t.adminPool.query(
      `update notifications set created_at = now() - make_interval(hours => $2::int + 1)
        where payload ->> 'requestId' = $1`,
      [id, NOTIFICATIONS.staleHours],
    );
    await deliver();
    for (const row of await pushesOf(id))
      expect(row).toMatchObject({ status: "cancelled", error: "stale" });
  });

  it("мёртвый токен стирается; вышел из приложения — на этот телефон не шлём", async () => {
    const seller = await flow.member(store.orgId, "cashier");
    const dead = await device(seller, "fcm");
    sender.dead.add(dead);
    const b1 = await login(app, codes, "client");
    const id = await request(b1.accessToken, { productId: await product(store, "Зеркало") });
    await deliver();
    expect((await pushesOf(id)).find((r) => r.user_id === seller.userId)).toMatchObject({
      status: "cancelled",
    });
    const { rows } = await t.adminPool.query<{ push_token: string | null }>(
      `select push_token from devices where user_id = $1`,
      [seller.userId],
    );
    expect(rows).toEqual([{ push_token: null }]);

    const left = await flow.member(store.orgId, "cashier");
    const token = await device(left, "apns");
    await t.adminPool.query(`update sessions set revoked_at = now() where user_id = $1`, [
      left.userId,
    ]);
    const b2 = await login(app, codes, "client");
    const id2 = await request(b2.accessToken, { productId: await product(store, "Вешалка") });
    await deliver();
    expect(sender.sent.some((s) => s.target.token === token)).toBe(false);
    expect((await pushesOf(id2)).find((r) => r.user_id === left.userId)).toMatchObject({
      status: "cancelled",
      error: "no_device",
    });
  });

  it(`провайдер не ответил — повтор, после ${NOTIFICATIONS.attempts} попыток — failed; токен цел`, async () => {
    const seller = await flow.member(store.orgId, "cashier");
    const token = await device(seller, "apns");
    sender.hold = true;
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Табурет") });
    for (let i = 0; i < NOTIFICATIONS.attempts; i += 1) await deliver();
    expect((await pushesOf(id)).find((r) => r.user_id === seller.userId)).toMatchObject({
      status: "failed",
      error: "нет ответа",
    });
    const { rows } = await t.adminPool.query<{ push_token: string | null }>(
      `select push_token from devices where user_id = $1`,
      [seller.userId],
    );
    expect(rows).toEqual([{ push_token: token }]);
  });

  it("итог — только с меткой захвата: чужой обработчик его не перепишет", async () => {
    const seller = await flow.member(store.orgId, "cashier");
    await device(seller, "fcm");
    sender.hold = true;
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Банкетка") });
    await app.pushDispatcher.drain();
    await ripen();
    const claimed = await t.adminPool.query<{ id: string; locked_at: string }>(
      `select c.id, c.locked_at::text from app_push_claim(50) c where c.request_id = $1`,
      [id],
    );
    const row = claimed.rows.find(Boolean);
    expect(row).toBeDefined();
    await t.adminPool.query(
      `select app_push_done($1, $2::timestamptz - interval '1 second', 'sent', null, null, '{}')`,
      [row?.id, row?.locked_at],
    );
    const { rows } = await t.adminPool.query<{ status: string }>(
      `select status from notifications where id = $1`,
      [row?.id],
    );
    expect(rows[0]?.status).toBe("queued");
    await t.adminPool.query(`select app_push_done($1, $2::timestamptz, 'sent', null, null, '{}')`, [
      row?.id,
      row?.locked_at,
    ]);
    const after = await t.adminPool.query<{ status: string }>(
      `select status from notifications where id = $1`,
      [row?.id],
    );
    expect(after.rows[0]?.status).toBe("sent");
  });

  it("очередь — только для фоновой отправки: из запроса с входом — 42501", async () => {
    const err = await withRlsContext(
      t.appDb,
      { userId: store.userId, orgId: store.orgId, surface: "business" },
      (tx) => tx.execute(sql`select * from public.app_push_claim(5)`),
    ).catch((e: unknown) => e);
    expect(sqlState(err)).toBe("42501");
  });
});

describe("экран заявки", () => {
  it("своя — с телефоном, наблюдателю тоже; чужому магазину — 404", async () => {
    const buyer = await login(app, codes, "client");
    const id = await request(buyer.accessToken, { productId: await product(store, "Пенал") });
    const own = await flow.call(store.orgToken, "GET", `/v1/org/requests/${id}`);
    expect(own.statusCode, own.body).toBe(200);
    expect(own.json()).toMatchObject({ id, phone: "+79281234567", status: "new", title: "Пенал" });
    const viewer = await flow.call(staff.viewer.orgToken, "GET", `/v1/org/requests/${id}`);
    expect(viewer.statusCode).toBe(200);
    const other = await flow.call(rival.orgToken, "GET", `/v1/org/requests/${id}`);
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain("9281234567");
  });
});
