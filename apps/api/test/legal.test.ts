// Правила, политика и согласие (цикл 9, Л-1, Л-4): «Принимаю» — только текущие
// версии (packages/texts/ru/legal.ts), пишется функцией базы с версией и
// поверхностью; договор хранит версию согласия, страница которого вошла в PDF.
import { t } from "@rasrochka/texts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { contractPdfLines } from "../src/contracts/pdf";
import { type CapturedCodes, login, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const ENV = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t0: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t0 = await createTestDatabase();
  ({ app, codes } = await startApp(t0, { env: ENV }));
  flow = contractFlow(app, codes, t0);
});

afterAll(async () => {
  await app.close();
  await t0.drop();
});

const current = { terms: t.legal.terms.version, privacy: t.legal.privacy.version };

describe("правила и политика", () => {
  it("первый вход — нужно принять; «Принимаю» — текущие версии в базе; старая версия — 409", async () => {
    const s = await login(app, codes, "client");
    const before = await flow.call(s.accessToken, "GET", "/v1/me/legal");
    expect(before.json()).toEqual({
      current,
      accepted: { terms: null, privacy: null },
      needed: true,
    });
    const stale = await flow.call(s.accessToken, "POST", "/v1/me/legal", {
      terms: "0.0",
      privacy: current.privacy,
    });
    expect(stale.statusCode).toBe(409);
    const ok = await flow.call(s.accessToken, "POST", "/v1/me/legal", current);
    expect(ok.statusCode, ok.body).toBe(200);
    const after = await flow.call(s.accessToken, "GET", "/v1/me/legal");
    expect(after.json()).toMatchObject({ accepted: current, needed: false });
    const { rows } = await t0.adminPool.query(
      "select doc, version, surface from legal_acceptances where user_id = $1 order by doc",
      [s.userId],
    );
    expect(rows).toEqual([
      { doc: "privacy", version: current.privacy, surface: "client" },
      { doc: "terms", version: current.terms, surface: "client" },
    ]);
  });

  it("договор: версия согласия — та, что на странице PDF; страница — отдельный блок с подписью", async () => {
    const { id } = await flow.awaitingContract();
    const { rows } = await t0.adminPool.query(
      "select pd_consent_version as v from contracts where id = $1",
      [id],
    );
    expect(rows[0]?.v).toBe(t.legal.consent.version);
    const lines = contractPdfLines({
      number: "А-1",
      date: "2026-11-05",
      seller: { name: "Магазин", inn: null, address: null, phone: null },
      buyer: { name: "Покупатель", birthDate: null, passport: null, phone: null },
      items: [],
      priceKop: 0n,
      downKop: 0n,
      markupKop: 0n,
      totalKop: 0n,
      remainingKop: 0n,
      markupShare: null,
      schedule: [],
      scheduleKind: "monthly",
      clauses: [],
      guarantors: [],
      inspected: false,
      consent: t.legal.consent,
    });
    expect(lines).toContain(t.legal.consent.title);
    expect(lines).toContain(t.legal.pdf.signature);
  });
});
