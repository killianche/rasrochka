// Матрица прав (D-073): каждое действие закрыто на сервере по ORG_ACTIONS, и
// нет маршрута магазина или админки, который проверял бы права мимо неё.
import { ORG_ACTIONS, ORG_ROLES, type OrgAction, type OrgRole } from "@rasrochka/rules";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { GUARDED_URL, registerPermissions } from "../src/http/permissions";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

/**
 * Действия без своего маршрута: видимость раздела в вебе или право, которое
 * проверяет база внутри другой операции (взнос — в contract_activate,
 * просрочка клиента — в create_contract_draft).
 */
const NO_ROUTES_YET: readonly OrgAction[] = [
  // Утренняя сводка (D-134): право получателя push — проверяет план в базе, маршрута нет.
  "today.digest",
  "contracts.overrideOverdue",
  // «Не оформлять» (D-091): проверка внутри оформления договора, своего маршрута нет.
  "contracts.overrideStop",
  // Скидка при досрочке — проверка внутри «Досрочно» (E1.9, D-083), своего маршрута нет.
  "contracts.discount",
  // Отметка просрочки (E1.10, D-085): один маршрут /delinquency, вид — проверка внутри.
  "contracts.markHardship",
  "contracts.markProcrastinator",
  "org.reviewNote",
];

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
const tokens = {} as Record<OrgRole, string>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  tokens.owner = owner.orgToken;
  for (const role of ORG_ROLES.filter((r) => r !== "owner")) {
    const s = await login(app, codes);
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
      [owner.orgId, s.userId, role],
    );
    tokens[role] = await switchOrg(app, s, owner.orgId);
  }
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const fill = (url: string) =>
  url.replace(/:[a-zA-Z]+/g, "00000000-0000-4000-8000-000000000000").replace(/\*$/, "");

describe("маршруты и матрица", () => {
  it("у каждого маршрута /v1/org и /v1/admin есть действие из матрицы", () => {
    const guarded = app.routeActions.filter((r) => GUARDED_URL.test(r.url));
    expect(guarded.length).toBeGreaterThan(20);
    for (const r of guarded) expect(r.action, `${r.method} ${r.url}`).not.toBeNull();
  });

  it("HEAD-маршруты (к каждому GET) получают то же действие", () => {
    const heads = app.routeActions.filter((r) => r.method === "HEAD" && GUARDED_URL.test(r.url));
    expect(heads.length).toBeGreaterThan(5);
    for (const h of heads) expect(h.action, h.url).not.toBeNull();
  });

  it("маршрут магазина без действия не регистрируется", async () => {
    const bare = Fastify();
    registerPermissions(bare);
    bare.register(async (v1) => v1.get("/org/secret", async () => "x"), { prefix: "/v1" });
    await expect(bare.ready()).rejects.toThrow(/без config.action/);
  });

  it("каждое действие магазина — либо с маршрутом, либо в списке «ещё нет»", () => {
    const routed = new Set(app.routeActions.map((r) => r.action));
    for (const action of Object.keys(ORG_ACTIONS) as OrgAction[]) {
      expect(routed.has(action) || NO_ROUTES_YET.includes(action), action).toBe(true);
      if (routed.has(action))
        expect(NO_ROUTES_YET, `${action} уже с маршрутом`).not.toContain(action);
    }
  });
});

describe("«только чтение» — по ORG_ACTION_NEEDS, а не по методу", () => {
  it("приостановленный магазин: менять товар нельзя, считать платёж (POST) — можно", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    const edit = await app.inject({
      method: "POST",
      url: "/v1/org/products",
      headers: bearer(owner.orgToken),
      payload: {},
    });
    expect(edit.statusCode).toBe(403);
    expect(edit.json().error.code).toBe("org.read_only");
    const quote = await app.inject({
      method: "POST",
      url: `/v1/org/tariffs/${fill(":id")}/quote`,
      headers: bearer(owner.orgToken),
      payload: { priceKop: 1_000_000, termMonths: 6 },
    });
    expect(quote.json().error?.code).not.toBe("org.read_only");
  });
});

describe("сервер закрывает каждое действие по матрице", () => {
  const routed = () =>
    app.routeActions.filter(
      (r) => r.action !== null && r.action in ORG_ACTIONS && r.method !== "HEAD",
    );

  it("роль вне матрицы — 403 org.role_forbidden с текстом из матрицы, роль из матрицы — не 403 по роли", async () => {
    let checked = 0;
    for (const r of routed()) {
      const allowed = ORG_ACTIONS[r.action as OrgAction] as readonly OrgRole[];
      for (const role of ORG_ROLES) {
        const res = await app.inject({
          method: r.method as "GET",
          url: `${fill(r.url)}`,
          headers: bearer(tokens[role]),
          ...(r.method === "GET" || r.method === "DELETE" ? {} : { payload: {} }),
        });
        const code = res.statusCode === 403 ? res.json().error?.code : null;
        const label = `${role} ${r.method} ${r.url}`;
        if (allowed.includes(role)) expect(code, label).not.toBe("org.role_forbidden");
        else expect(code, `${label}: ${res.body}`).toBe("org.role_forbidden");
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});
