// Сквозной путь договора для тестов маршрутов: магазин, условия, клиент,
// подпись звонком, взнос — как это делает продавец; вход покупателя с
// подтверждением личности (D-079). Общий для payments.test и buyer.test.
import { randomUUID } from "node:crypto";
import { quoteTariff, schedule, tariffFromKop } from "@rasrochka/core";
import { expect } from "vitest";
import type { App } from "../../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  randomPhone,
  switchOrg,
} from "./business";
import type { TestDatabase } from "./database";

type Method = "GET" | "POST" | "PUT" | "DELETE";

export const key = () => ({ "idempotency-key": randomUUID() });

export const TARIFF = {
  name: "Стандарт",
  description: null,
  isActive: true,
  priceMinKop: 100_000,
  priceMaxKop: 100_000_000,
  terms: [3, 6, 12],
  markup: { mode: "table" as const, table: { "3": 1000, "6": 1800, "12": 3000 } },
  markupBase: "financed" as const,
  minMarkupKop: 0,
  downMinBp: 2000,
  downMaxBp: 8000,
  allowZeroDown: false,
  paymentRoundKop: 5000 as const,
  equalPayments: false,
  graceDays: 3,
  allocationOrder: "fifo" as "fifo" | "from_end",
  guarantorsRequired: 0,
  appliesTo: "all" as const,
};

let passportSeq = 500_000;

export function nextFifth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 5))
    .toISOString()
    .slice(0, 10);
}

/** Помощники на конкретном приложении и базе теста. */
export function contractFlow(app: App, codes: CapturedCodes, t: TestDatabase) {
  const call = (token: string, method: Method, url: string, payload?: object, headers = {}) =>
    app.inject({
      method,
      url,
      headers: { ...bearer(token), ...headers },
      ...(payload ? { payload } : {}),
    });

  async function member(orgId: string, role: "manager" | "cashier" | "viewer") {
    const s = await login(app, codes);
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
      [orgId, s.userId, role],
    );
    return { ...s, orgToken: await switchOrg(app, s, orgId) };
  }

  /**
   * Договор зафиксирован и ждёт подтверждения клиента (sign/start): PDF есть,
   * подписи нет. Для подтверждения в приложении (E1.6г).
   */
  async function awaitingContract() {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [owner.orgId],
    );
    const tariff = await call(owner.orgToken, "POST", "/v1/org/tariffs", TARIFF);
    expect(tariff.statusCode, tariff.body).toBe(201);
    const phone = randomPhone().replace("+7928", "+7938");
    const client = await call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Ахильгова",
      firstName: "Мадина",
      birthDate: "1991-03-02",
      phone,
      passport: { series: "0000", number: String(passportSeq++) },
    });
    expect(client.statusCode, client.body).toBe(201);
    const personId = client.json().client.id as string;
    const draft = await call(owner.orgToken, "POST", "/v1/org/contracts", {
      personId,
      tariffId: tariff.json().id,
      items: [{ name: "Пылесос Dyson V15", qty: 1, unitPriceKop: 5_499_000 }],
      termMonths: 6,
      downKop: 1_100_000,
      firstDueDate: nextFifth(),
      clauses: ["acceleration"],
    });
    expect(draft.statusCode, draft.body).toBe(201);
    const id = draft.json().id as string;
    const seen = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`);
    expect(seen.statusCode, seen.body).toBe(200);
    const signed = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
    expect(signed.statusCode, signed.body).toBe(200);
    return { owner, id, personId, phone, card: signed.json() };
  }

  /** Работающий магазин, условия и действующий договор (подпись звонком, взнос наличными). */
  async function activeContract(
    order: "fifo" | "from_end" = "fifo",
    terms = { priceKop: 4_599_000, termMonths: 6 },
  ) {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [owner.orgId],
    );
    const tariff = await call(owner.orgToken, "POST", "/v1/org/tariffs", {
      ...TARIFF,
      allocationOrder: order,
    });
    expect(tariff.statusCode, tariff.body).toBe(201);
    const phone = randomPhone().replace("+7928", "+7938");
    const client = await call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Аушев",
      firstName: "Мурад",
      birthDate: "1990-05-12",
      phone,
      passport: { series: "0000", number: String(passportSeq++) },
    });
    expect(client.statusCode, client.body).toBe(201);
    const personId = client.json().client.id as string;
    const draft = await call(owner.orgToken, "POST", "/v1/org/contracts", {
      personId,
      tariffId: tariff.json().id,
      items: [{ name: "Samsung Galaxy A55 8/256", qty: 1, unitPriceKop: terms.priceKop }],
      termMonths: terms.termMonths,
      downKop: 1_000_000,
      firstDueDate: nextFifth(),
      clauses: [],
    });
    expect(draft.statusCode, draft.body).toBe(201);
    const id = draft.json().id as string;
    const seen = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`);
    expect(seen.statusCode, seen.body).toBe(200);
    const signed = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
    expect(signed.statusCode, signed.body).toBe(200);
    const start = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/start`);
    const verify = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/verify`, {
      otpId: start.json().otpId,
      code: codes.codeFor(phone),
    });
    expect(verify.statusCode, verify.body).toBe(200);
    const active = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/activate`,
      { downPaymentMethod: "cash" },
      key(),
    );
    expect(active.statusCode, active.body).toBe(200);
    const q = quoteTariff(tariffFromKop({ ...TARIFF }), {
      price: BigInt(terms.priceKop),
      termMonths: terms.termMonths,
      down: 1_000_000n,
    });
    return { owner, id, personId, phone, card: active.json(), rows: schedule(q, nextFifth()) };
  }

  /**
   * Вход покупателя: номер из карточки клиента + 4 цифры паспорта (D-079) —
   * так человек привязывается и подтверждает личность на этом входе.
   */
  async function buyerLogin(personId: string, phone: string): Promise<string> {
    const s = await login(app, codes, "client", phone);
    const { rows } = await t.adminPool.query<{ tail: string }>(
      "select passport_tail as tail from persons where id = $1",
      [personId],
    );
    const res = await call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: rows[0]?.tail,
    });
    expect(res.json(), res.body).toMatchObject({ ok: true });
    return s.accessToken;
  }

  return { call, member, activeContract, awaitingContract, buyerLogin };
}
