// Отзывы в обе стороны, споры и модерация (E2.3, D-118; 05 §4.5 и §5, D-047):
// кто пишет, читает, отвечает, оспаривает и решает; чужое — как
// несуществующее (IDOR); негатив и «злостная» уходят другим магазинам и в
// рейтинг только через 7 дней и не при открытом споре; сводка — без текста и
// без названий магазинов; роль API таблиц не читает.
import { randomBytes } from "node:crypto";
import type { RatingFacts } from "@rasrochka/core";
import { REVIEWS } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import {
  type CapturedCodes,
  login,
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

const KEY = randomBytes(32).toString("base64");
const box = new SecretBox(Buffer.from(KEY, "base64"));
const KEYS = {
  DATA_ENCRYPTION_KEY: KEY,
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 7).toString("base64"),
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

const q = async <T = Record<string, unknown>>(text: string, values: unknown[] = []) =>
  (await t.adminPool.query(text, values)).rows as T[];

/** Мимо заморозки договора и триггеров — только в тесте. */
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

const closeContract = (id: string, status = "completed") =>
  raw(`update contracts set status = $2, closed_at = now() where id = $1`, [id, status]);
const overdueDays = (id: string, days: number) =>
  raw(`update contracts set overdue_days = $2 where id = $1`, [id, days]);

async function facts(personId: string) {
  const [r] = await q<{ f: RatingFacts }>(`select public.app_rating_facts($1) as f`, [personId]);
  return r?.f as RatingFacts;
}

/** Админ платформы со вторым шагом. */
async function admin(role: "superadmin" | "moderator" | "support") {
  const phone = randomPhone();
  const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
  const s = await login(app, codes, "business", phone);
  const res = await flow.call(s.accessToken, "POST", "/v1/auth/second-step", {
    code: totpCode(secret, totpStep(Date.now())),
  });
  expect(res.statusCode, res.body).toBe(200);
  return s.accessToken;
}

const GOOD = { stars: 5, tags: ["onTime"], body: "Платил вовремя, спасибо" };
const BAD = { stars: 2, tags: ["late", "reminded"], body: "Задерживал, приходилось звонить" };

const orgReview = (token: string, contractId: string, body: object) =>
  flow.call(token, "PUT", `/v1/org/contracts/${contractId}/review`, body);
const myReview = (token: string, contractId: string, body: object) =>
  flow.call(token, "PUT", `/v1/me/contracts/${contractId}/review`, body);

/** Договор закрыт, покупатель вошёл. */
async function closedDeal() {
  const c = await flow.activeContract();
  await closeContract(c.id);
  const buyer = await flow.buyerLogin(c.personId, c.phone);
  return { ...c, buyer };
}

describe("магазин о покупателе", () => {
  it("только по своему подтверждённому договору и когда можно: закрыт или просрочка ≥ 60 дней", async () => {
    const { owner, id, personId } = await flow.activeContract();
    const early = await orgReview(owner.orgToken, id, GOOD);
    expect(early.statusCode, early.body).toBe(409);
    expect(early.json().error.code).toBe("reviews.not_allowed");

    await overdueDays(id, REVIEWS.orgAfterOverdueDays);
    const ok = await orgReview(owner.orgToken, id, BAD);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ stars: 2, tags: ["late", "reminded"], hidden: false });

    // Чужой магазин — как несуществующий договор.
    const other = await ownerWithStore(app, codes, "Мебель Назрань");
    await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [other.orgId]);
    expect((await orgReview(other.orgToken, id, GOOD)).statusCode).toBe(404);
    // Кассир и наблюдатель отзыв не пишут; наблюдатель читает.
    const cashier = await flow.member(owner.orgId, "cashier");
    expect((await orgReview(cashier.orgToken, id, GOOD)).statusCode).toBe(403);
    const viewer = await flow.member(owner.orgId, "viewer");
    expect((await orgReview(viewer.orgToken, id, GOOD)).statusCode).toBe(403);
    const list = await flow.call(viewer.orgToken, "GET", `/v1/org/clients/${personId}/reviews`);
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().contracts).toEqual([
      expect.objectContaining({ contractId: id, canWrite: true, review: expect.any(Object) }),
    ]);
    // Чужой клиент — 404, не пустой список.
    expect(
      (await flow.call(other.orgToken, "GET", `/v1/org/clients/${personId}/reviews`)).statusCode,
    ).toBe(404);
  });

  it("бумажный договор (не подтверждён клиентом) — отзыва нет", async () => {
    const { owner, id } = await flow.activeContract();
    await closeContract(id);
    await raw(
      `update contracts set confirmed_by_client = false, client_confirmed_at = null, confirmation_method = 'paper' where id = $1`,
      [id],
    );
    expect((await orgReview(owner.orgToken, id, GOOD)).statusCode).toBe(409);
  });

  it("текст без телефонов и ссылок, метки своей стороны; правка — 14 дней", async () => {
    const { owner, id } = await closedDeal();
    const phone = await orgReview(owner.orgToken, id, { ...GOOD, body: "звоните 8 928 123 45 67" });
    expect(phone.statusCode).toBe(400);
    expect(phone.json().error.code).toBe("reviews.text");
    expect((await orgReview(owner.orgToken, id, { ...GOOD, tags: ["rude"] })).statusCode).toBe(400);
    expect((await orgReview(owner.orgToken, id, { ...GOOD, stars: 6 })).statusCode).toBe(400);

    const first = await orgReview(owner.orgToken, id, GOOD);
    expect(first.statusCode, first.body).toBe(200);
    const edited = await orgReview(owner.orgToken, id, { ...GOOD, stars: 4 });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json()).toMatchObject({ id: first.json().id, stars: 4 });
    expect(
      Number((await q(`select count(*) from reviews where contract_id = $1`, [id]))[0]?.count),
    ).toBe(1);

    await raw(`update reviews set created_at = now() - interval '15 days' where contract_id = $1`, [
      id,
    ]);
    const late = await orgReview(owner.orgToken, id, { ...GOOD, stars: 3 });
    expect(late.statusCode).toBe(409);
    expect(late.json().error.code).toBe("reviews.too_late");
  });
});

describe("покупатель о магазине, ответы и споры", () => {
  it("покупатель пишет по своему договору; магазин видит отзыв о себе, другой магазин — нет", async () => {
    const { owner, id, buyer } = await closedDeal();
    const mine = await myReview(buyer, id, {
      stars: 4,
      tags: ["fairTerms", "polite"],
      body: "Оформили быстро",
    });
    expect(mine.statusCode, mine.body).toBe(200);
    // Метка другой стороны — 400.
    expect((await myReview(buyer, id, { stars: 4, tags: ["late"] })).statusCode).toBe(400);

    // Чужой договор — 404.
    const stranger = await closedDeal();
    expect((await myReview(stranger.buyer, id, { stars: 1, tags: [] })).statusCode).toBe(404);

    const about = await flow.call(owner.orgToken, "GET", "/v1/org/reviews");
    expect(about.statusCode, about.body).toBe(200);
    expect(about.json().reviews).toEqual([
      expect.objectContaining({ stars: 4, author: "Мурад А.", body: "Оформили быстро" }),
    ]);
    expect(about.json()).toMatchObject({ count: 1, average: 4 });
    const theirs = await flow.call(stranger.owner.orgToken, "GET", "/v1/org/reviews");
    expect(theirs.json().reviews).toEqual([]);

    // Магазину путь покупателя закрыт, покупателю — кабинет.
    expect((await flow.call(owner.orgToken, "GET", "/v1/me/reviews")).statusCode).toBe(403);
    expect([401, 403]).toContain((await flow.call(buyer, "GET", "/v1/org/reviews")).statusCode);
  });

  it("ответ — только другой стороне и один раз; чужой отзыв по id — 404", async () => {
    const { owner, id, buyer } = await closedDeal();
    const store = await orgReview(owner.orgToken, id, GOOD);
    const storeId = store.json().id as string;
    const mine = await myReview(buyer, id, { stars: 3, tags: [] });
    const mineId = mine.json().id as string;

    // Автор своему отзыву не отвечает.
    expect(
      (await flow.call(owner.orgToken, "POST", `/v1/org/reviews/${storeId}/reply`, { body: "Да" }))
        .statusCode,
    ).toBe(404);
    expect(
      (await flow.call(buyer, "POST", `/v1/me/reviews/${mineId}/reply`, { body: "Ок" })).statusCode,
    ).toBe(404);

    const r1 = await flow.call(owner.orgToken, "POST", `/v1/org/reviews/${mineId}/reply`, {
      body: "Спасибо за отзыв",
    });
    expect(r1.statusCode, r1.body).toBe(200);
    expect(r1.json().reply).toMatchObject({ body: "Спасибо за отзыв" });
    const r2 = await flow.call(owner.orgToken, "POST", `/v1/org/reviews/${mineId}/reply`, {
      body: "Ещё раз",
    });
    expect(r2.statusCode).toBe(409);

    const b1 = await flow.call(buyer, "POST", `/v1/me/reviews/${storeId}/reply`, {
      body: "Спасибо и вам",
    });
    expect(b1.statusCode, b1.body).toBe(200);

    // Другой магазин и другой покупатель — 404.
    const stranger = await closedDeal();
    expect(
      (
        await flow.call(stranger.owner.orgToken, "POST", `/v1/org/reviews/${mineId}/reply`, {
          body: "Чужой",
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await flow.call(stranger.buyer, "POST", `/v1/me/reviews/${storeId}/dispute`, {
          reason: "Это не про меня",
        })
      ).statusCode,
    ).toBe(404);
  });

  it("спор: другая сторона, один; у магазина — только владелец", async () => {
    const { owner, id, buyer } = await closedDeal();
    const store = (await orgReview(owner.orgToken, id, BAD)).json();
    const mine = (await myReview(buyer, id, { stars: 1, tags: ["rude"] })).json();

    const seller = await flow.member(owner.orgId, "manager");
    expect(
      (
        await flow.call(seller.orgToken, "POST", `/v1/org/reviews/${mine.id}/dispute`, {
          reason: "Покупателю не грубили",
        })
      ).statusCode,
    ).toBe(403);
    const d1 = await flow.call(owner.orgToken, "POST", `/v1/org/reviews/${mine.id}/dispute`, {
      reason: "Покупателю не грубили",
    });
    expect(d1.statusCode, d1.body).toBe(201);
    expect(d1.json()).toMatchObject({ status: "open" });
    expect(
      (
        await flow.call(owner.orgToken, "POST", `/v1/org/reviews/${mine.id}/dispute`, {
          reason: "Ещё раз оспорю",
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (await flow.call(buyer, "POST", `/v1/me/reviews/${store.id}/dispute`, { reason: "Нет" }))
        .statusCode,
    ).toBe(400);
    const d2 = await flow.call(buyer, "POST", `/v1/me/reviews/${store.id}/dispute`, {
      reason: "Платил вовремя, есть чеки",
    });
    expect(d2.statusCode, d2.body).toBe(201);

    const me = (await flow.call(buyer, "GET", "/v1/me/reviews")).json();
    expect(me.aboutMe).toEqual([
      expect.objectContaining({
        id: store.id,
        store: expect.any(String),
        dispute: expect.objectContaining({ status: "open" }),
      }),
    ]);
    expect(me.mine[0]).toMatchObject({
      contractId: id,
      review: expect.objectContaining({ id: mine.id }),
    });
  });
});

describe("видимость другим магазинам и рейтинг (D-047)", () => {
  it("негатив — через 7 дней и не при открытом споре; хороший — сразу", async () => {
    const { owner, id, personId, buyer } = await closedDeal();
    await orgReview(owner.orgToken, id, BAD);
    expect((await facts(personId)).reviews).toEqual([]);
    const me = (await flow.call(buyer, "GET", "/v1/me/reviews")).json();
    expect(me.aboutMe[0].othersFrom).toEqual(expect.any(String));
    expect(me.fresh).toBe(1);

    await raw(`update reviews set notice_at = now() - interval '8 days' where contract_id = $1`, [
      id,
    ]);
    const f = await facts(personId);
    expect(f.reviews).toHaveLength(1);
    expect(f.reviews[0]?.stars).toBe(2);
    expect(f.reviews[0]?.weight).toBeGreaterThan(0.99);

    // Спор открыт — отзыв не уходит.
    const [rv] = await q<{ id: string }>(`select id from reviews where contract_id = $1`, [id]);
    await flow.call(buyer, "POST", `/v1/me/reviews/${rv?.id}/dispute`, {
      reason: "Платил вовремя, есть чеки",
    });
    expect((await facts(personId)).reviews).toEqual([]);

    const good = await closedDeal();
    await orgReview(good.owner.orgToken, good.id, GOOD);
    expect((await facts(good.personId)).reviews).toEqual([expect.objectContaining({ stars: 5 })]);
    // Пересчёт сразу после отзыва — причина «Оценка магазинов» в рейтинге.
    const [s] = await q<{ reasons: { code: string }[] }>(
      `select reasons from person_scores where person_id = $1`,
      [good.personId],
    );
    expect(s?.reasons.map((r) => r.code)).toContain("reviews");
  });

  it("сводка другому магазину: оценка и метки без текста и названий; «долг погашен» рядом со «злостной»", async () => {
    const { owner, id, personId, phone, buyer } = await closedDeal();
    await orgReview(owner.orgToken, id, { ...BAD, body: "Секретный текст отзыва" });
    await raw(`update reviews set notice_at = now() - interval '8 days' where contract_id = $1`, [
      id,
    ]);
    // «Злостная» на закрытом договоре — «долг погашен».
    await raw(
      `update contracts set delinquency_status = 'procrastinator', delinquency_reason = 'Не платил',
              delinquency_set_at = now() - interval '9 days' where id = $1`,
      [id],
    );
    const other = await ownerWithStore(app, codes, "Ковры Магас");
    await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [other.orgId]);
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)`,
      [other.orgId, personId, phone],
    );
    const url = `/v1/org/clients/${personId}/history`;
    await flow.call(other.orgToken, "POST", url, { method: "app" });
    const lid = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    const sum = await flow.call(other.orgToken, "GET", `${url}/summary`);
    expect(sum.statusCode, sum.body).toBe(200);
    expect(sum.json()).toMatchObject({
      reviews: { count: 1, average: 2, debtPaid: 1 },
      malicious: 0,
      maliciousRepaid: 1,
    });
    expect(sum.json().reviews.tags).toEqual(
      expect.arrayContaining([
        { tag: "late", n: 1 },
        { tag: "reminded", n: 1 },
      ]),
    );
    const [store] = await q<{ name: string }>(`select name from orgs where id = $1`, [owner.orgId]);
    expect(sum.body).not.toContain("Секретный");
    expect(sum.body).not.toContain(store?.name);
    // Оплаченный договор: «злостная» в рейтинг не входит (погашение восстанавливает).
    expect((await facts(personId)).procrastinator).toBe(0);
  });
});

describe("«злостная»: спор покупателя, обоснование магазина, решение админки", () => {
  it("видна другим через 7 дней; спор прячет; «Снять» снимает отметку и пересчитывает", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    await raw(
      `update contracts set delinquency_status = 'procrastinator', delinquency_reason = 'Не платит',
              delinquency_set_at = now() where id = $1`,
      [id],
    );
    expect((await facts(personId)).procrastinator).toBe(0);
    let me = (await flow.call(buyer, "GET", "/v1/me/reviews")).json();
    expect(me.marks).toEqual([
      expect.objectContaining({ contractId: id, canDispute: true, othersFrom: expect.any(String) }),
    ]);

    await raw(`update contracts set delinquency_set_at = now() - interval '8 days' where id = $1`, [
      id,
    ]);
    expect((await facts(personId)).procrastinator).toBe(1);

    // Чужой договор — 404; свой — спор.
    const stranger = await closedDeal();
    expect(
      (
        await flow.call(stranger.buyer, "POST", `/v1/me/contracts/${id}/delinquency/dispute`, {
          reason: "Это не мой договор",
        })
      ).statusCode,
    ).toBe(404);
    const d = await flow.call(buyer, "POST", `/v1/me/contracts/${id}/delinquency/dispute`, {
      reason: "Платил, магазин не отметил",
    });
    expect(d.statusCode, d.body).toBe(201);
    expect(
      (
        await flow.call(buyer, "POST", `/v1/me/contracts/${id}/delinquency/dispute`, {
          reason: "Ещё один спор",
        })
      ).statusCode,
    ).toBe(409);
    expect((await facts(personId)).procrastinator).toBe(0);
    me = (await flow.call(buyer, "GET", "/v1/me/reviews")).json();
    expect(me.marks[0]).toMatchObject({ canDispute: false, dispute: { status: "open" } });

    // Магазин видит спор и пишет обоснование; продавец — нет; другой магазин — 404.
    const list = (await flow.call(owner.orgToken, "GET", "/v1/org/reviews")).json();
    const disputeId = list.disputes[0].id as string;
    expect(list.disputes[0]).toMatchObject({
      contractId: id,
      reason: "Платил, магазин не отметил",
    });
    const seller = await flow.member(owner.orgId, "manager");
    const noteUrl = `/v1/org/delinquency-disputes/${disputeId}/note`;
    expect(
      (await flow.call(seller.orgToken, "POST", noteUrl, { note: "Есть переписка" })).statusCode,
    ).toBe(403);
    expect(
      (await flow.call(stranger.owner.orgToken, "POST", noteUrl, { note: "Есть переписка" }))
        .statusCode,
    ).toBe(404);
    const note = await flow.call(owner.orgToken, "POST", noteUrl, {
      note: "Есть переписка, три звонка",
    });
    expect(note.statusCode, note.body).toBe(200);

    // Админка: поддержка видит, но не решает; модератор снимает отметку.
    const support = await admin("support");
    const queue = await flow.call(support, "GET", "/v1/admin/reviews");
    expect(queue.statusCode, queue.body).toBe(200);
    expect(queue.json().disputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: disputeId,
          kind: "mark",
          storeNote: "Есть переписка, три звонка",
        }),
      ]),
    );
    const decideUrl = `/v1/admin/delinquency-disputes/${disputeId}`;
    expect(
      (await flow.call(support, "POST", decideUrl, { decision: "removed", note: "Нет документов" }))
        .statusCode,
    ).toBe(403);
    const moderator = await admin("moderator");
    const done = await flow.call(moderator, "POST", decideUrl, {
      decision: "removed",
      note: "Нет документов",
    });
    expect(done.statusCode, done.body).toBe(200);
    const [c] = await q<{ delinquency_status: string }>(
      `select delinquency_status from contracts where id = $1`,
      [id],
    );
    expect(c?.delinquency_status).toBe("none");
    expect(
      (await flow.call(moderator, "POST", decideUrl, { decision: "upheld", note: "Повтор" }))
        .statusCode,
    ).toBe(409);
    const [ev] = await q<{ n: string }>(
      `select count(*) as n from contract_events where contract_id = $1 and type = 'contract.delinquency_cleared'`,
      [id],
    );
    expect(Number(ev?.n)).toBe(1);
  });

  it("списанный при «злостной» — «не вернул долг»", async () => {
    const { id, personId } = await flow.activeContract();
    await raw(
      `update contracts set status = 'written_off', closed_at = now(), delinquency_status = 'procrastinator',
              delinquency_reason = 'Не платит', delinquency_set_at = now() - interval '30 days' where id = $1`,
      [id],
    );
    expect(await facts(personId)).toMatchObject({ procrastinator: 1, badDebts: 1 });
  });
});

describe("модерация отзывов", () => {
  it("«Снять» по спору скрывает отзыв; скрыть и вернуть — только с правом", async () => {
    const { owner, id, personId, buyer } = await closedDeal();
    const store = (
      await orgReview(owner.orgToken, id, { ...GOOD, stars: 1, body: "Обманщик" })
    ).json();
    await raw(`update reviews set notice_at = now() - interval '8 days' where id = $1`, [store.id]);
    const d = (
      await flow.call(buyer, "POST", `/v1/me/reviews/${store.id}/dispute`, {
        reason: "Оскорбление, я платил",
      })
    ).json();
    const moderator = await admin("moderator");
    const queue = (await flow.call(moderator, "GET", "/v1/admin/reviews")).json();
    expect(queue.disputes).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: d.id, kind: "review" })]),
    );
    expect(queue.recent).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: store.id, body: "Обманщик" })]),
    );
    const res = await flow.call(moderator, "POST", `/v1/admin/review-disputes/${d.id}`, {
      decision: "removed",
      note: "Оскорбление",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await facts(personId)).reviews).toEqual([]);
    const me = (await flow.call(buyer, "GET", "/v1/me/reviews")).json();
    expect(me.aboutMe[0]).toMatchObject({ hidden: true, dispute: { status: "removed" } });
    // Автор видит «Скрыт модератором» и править не может.
    const mine = (
      await flow.call(owner.orgToken, "GET", `/v1/org/clients/${personId}/reviews`)
    ).json();
    expect(mine.contracts[0].review).toMatchObject({ hidden: true });
    expect((await orgReview(owner.orgToken, id, GOOD)).statusCode).toBe(409);

    const support = await admin("support");
    const hideUrl = `/v1/admin/reviews/${store.id}/visibility`;
    expect(
      (await flow.call(support, "POST", hideUrl, { hidden: false, reason: "Вернуть" })).statusCode,
    ).toBe(403);
    const back = await flow.call(moderator, "POST", hideUrl, { hidden: false, reason: "Вернуть" });
    expect(back.statusCode, back.body).toBe(200);
    // Магазину и покупателю админка закрыта.
    expect((await flow.call(owner.orgToken, "GET", "/v1/admin/reviews")).statusCode).toBe(403);
  });
});

describe("доступ в базе", () => {
  it("роль API не читает и не пишет таблицы отзывов и споров", async () => {
    for (const table of ["reviews", "review_disputes", "delinquency_disputes"]) {
      await expect(t.appPool.query(`select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(
      t.appPool.query(`select public.app_reviews_visible(gen_random_uuid())`),
    ).rejects.toThrow(/permission denied/);
  });

  it("функции покупателя — только приложению, магазина — только кабинету", async () => {
    const { owner, id } = await closedDeal();
    // Покупательский путь с токеном магазина — 403, не чужие данные.
    expect((await myReview(owner.orgToken, id, GOOD)).statusCode).toBe(403);
    expect(
      (
        await flow.call(owner.orgToken, "POST", `/v1/me/contracts/${id}/delinquency/dispute`, {
          reason: "Магазин не может",
        })
      ).statusCode,
    ).toBe(403);
  });
});
