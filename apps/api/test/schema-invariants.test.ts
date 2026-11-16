// Инварианты схемы — перенос docs/spec/verify-schema.test.sql (до раздела RLS).
// Каждый сценарий — отдельный it в своей транзакции с откатом: порядок не важен.
// Изоляция магазинов и клиента — в rls.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inRolledBackTx, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";
import { expectPgError } from "./support/pg-error";

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
});

afterAll(async () => {
  await t.drop();
});

const step = (fn: Parameters<typeof inRolledBackTx>[1]) => inRolledBackTx(t.adminPool, fn);

/** Договор с указанными суммами (остальное — как в примере 2). */
const insertContractSql = (number: string, totalPrice: number) => ({
  text: `insert into contracts (org_id, number, person_id, created_by, tariff_snapshot, cash_price, down_payment,
           financed_amount, markup_amount, total_price, installments_total, term_months, payment_day,
           first_due_date, remaining_total)
         values ($1, $2, $3, $4, '{}', 4599000, 1000000, 3599000, 647800, $5, 4246800, 6, 5, '2026-12-05', 4246800)`,
  values: [ids.orgA, number, ids.clientPerson, ids.ownerA, totalPrice],
});

describe("схема применяется миграциями", () => {
  it("в базе 45 таблиц спецификации (одну убрала 0079, D-141), счётчик номеров (0004), строки и фото загрузки (0006), ссылки фото и особые условия (0008), попытки второго шага админа (0010), реквизиты для оплаты (0019), бизнес-день пересчёта (0022), приглашения сотрудников (0025), журнал удалений аккаунта (0036), принятие правил (0037), «Не оформлять» (0041), непринятые приёмы без сети (0044), фото документов покупателя (0045), заявки в магазин (0056), фильтры разделов (0060), открытые сводки истории (0061), история рейтинга (0062), кто ввёл паспорт (0063), QR покупателя (0067), онлайн-оплата (0077)", async () => {
    const { rows } = await t.adminPool.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
    );
    expect(rows[0]?.n).toBe(68);
  });
});

describe("график", () => {
  it("сумма графика равна installments_total (42 468 ₽)", async () => {
    const { rows } = await t.adminPool.query<{ sum: string }>(
      "select sum(amount)::text as sum from installments where contract_id = $1",
      [ids.contractA],
    );
    expect(rows[0]?.sum).toBe("4246800");
  });
});

describe("формы тарифов рынка и шариатский профиль", () => {
  it("линейная наценка и фикс по ценовым диапазонам принимаются", async () => {
    await step(async (c) => {
      await c.query(
        `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_linear, min_markup,
           down_min_bp, down_max_bp, guarantors_required, guarantor_rules)
         values ($1, 'Линейный 9% + 3%×мес', 1000000, 50000000, '{3,6,9,12}', 'linear',
           '{"base_bp":900,"per_month_bp":300}', 50000, 2000, 8000, 0,
           '{"min_age":25,"not_spouse":true,"thresholds":[{"from_financed":7000000,"count":1},{"from_financed":20000000,"count":2}]}')`,
        [ids.orgA],
      );
      await c.query(
        `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_ranges, down_min_bp, down_max_bp)
         values ($1, 'Фикс по цене', 100, 6000000, '{3,4,6}', 'price_ranges',
           '[{"from":100,"to":2000000,"amounts":{"3":200000,"4":300000,"6":400000}},
             {"from":2000001,"to":6000000,"amounts":{"3":600000,"4":900000,"6":1200000}}]', 2000, 8000)`,
        [ids.orgA],
      );
      const { rows } = await c.query<{ n: number }>(
        "select count(*)::int as n from tariffs where org_id = $1",
        [ids.orgA],
      );
      expect(rows[0]?.n).toBe(3);
    });
  });

  it.each([
    [
      "linear без формулы",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, down_min_bp, down_max_bp)
       values ($1, 'linear без формулы', 100, 1000, '{3}', 'linear', 2000, 8000)`,
    ],
    [
      "linear с пустой формулой",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_linear, down_min_bp, down_max_bp)
       values ($1, 'linear пустой', 100, 1000, '{3}', 'linear', '{}', 2000, 8000)`,
    ],
    [
      "price_ranges без диапазонов",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, down_min_bp, down_max_bp)
       values ($1, 'ranges без диапазонов', 100, 1000, '{3}', 'price_ranges', 2000, 8000)`,
    ],
    [
      "price_ranges с пустым списком",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_ranges, down_min_bp, down_max_bp)
       values ($1, 'ranges пустой', 100, 1000, '{3}', 'price_ranges', '[]', 2000, 8000)`,
    ],
    [
      "минимальная наценка с копейками",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, min_markup, down_min_bp, down_max_bp)
       values ($1, 'мин. наценка с копейками', 100, 1000, '{3}', 'table', '{"3":1000}', 50050, 2000, 8000)`,
    ],
    [
      "срок меньше 3 месяцев",
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp)
       values ($1, 'срок 1 мес', 100, 1000, '{1,3}', 'table', '{"1":500,"3":1000}', 2000, 8000)`,
    ],
  ])("неверный тариф отклонён базой: %s", async (_name, query) => {
    await step(async (c) => {
      await expectPgError(c.query(query, [ids.orgA]), "23514");
    });
  });

  it("шариатский профиль магазина по умолчанию — шафиитский", async () => {
    const { rows } = await t.adminPool.query<{ sharia_profile: string }>(
      "select sharia_profile from orgs where id = $1",
      [ids.orgA],
    );
    expect(rows[0]?.sharia_profile).toBe("shafii");
  });

  const charityTariff = `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table,
      down_min_bp, down_max_bp, charity_penalty)
    values ($1, 'С садакой', 100, 1000, '{3}', 'table', '{"3":1000}', 2000, 8000, '{"amount":50000}')`;

  it("садака-обязательство в тарифе шафиитского магазина запрещено", async () => {
    await step(async (c) => {
      await expectPgError(c.query(charityTariff, [ids.orgA]), "P0001", "только в профиле AAOIFI");
    });
  });

  it("в профиле AAOIFI садака-обязательство включается", async () => {
    await step(async (c) => {
      await c.query("update orgs set sharia_profile = 'aaoifi' where id = $1", [ids.orgB]);
      const res = await c.query(charityTariff, [ids.orgB]);
      expect(res.rowCount).toBe(1);
    });
  });

  it("смена профиля с AAOIFI требует сначала выключить садаку в тарифах", async () => {
    await step(async (c) => {
      await c.query("update orgs set sharia_profile = 'aaoifi' where id = $1", [ids.orgB]);
      await c.query(charityTariff, [ids.orgB]);
      await expectPgError(
        c.query("update orgs set sharia_profile = 'shafii' where id = $1", [ids.orgB]),
        "P0001",
        "сначала выключите садака-обязательство",
      );
    });
  });

  it("поиск по ФИО: «Ӏ» = I = 1 = l, «ё» = «е»", async () => {
    const { rows } = await t.adminPool.query<Record<string, string>>(
      `select norm_name('Ӏалиев') as palochka, norm_name('1алиев') as one, norm_name('Iалиев') as latin_i,
              norm_name('lалиев') as latin_l, norm_name('Ёлкин') as yo, norm_name('елкин') as ye`,
    );
    const r = rows[0];
    expect(r?.one).toBe(r?.palochka);
    expect(r?.latin_i).toBe(r?.palochka);
    expect(r?.latin_l).toBe(r?.palochka);
    expect(r?.yo).toBe(r?.ye);
  });
});

describe("инварианты цены", () => {
  it("договор с неверной итоговой суммой отклонён базой", async () => {
    await step(async (c) => {
      await expectPgError(c.query(insertContractSql("А-BAD", 5246900)), "23514");
    });
  });

  it("оплачено + списано не превышает сумму платежа", async () => {
    await step(async (c) => {
      await expectPgError(
        c.query(
          "update installments set paid_amount = 600000, waived_amount = 200000 where contract_id = $1 and seq = 1",
          [ids.contractA],
        ),
        "23514",
      );
    });
  });

  it("рост стоимости подписанного договора запрещён", async () => {
    await step(async (c) => {
      await expectPgError(
        c.query(
          `update contracts set markup_amount = markup_amount + 10000, total_price = total_price + 10000,
             installments_total = installments_total + 10000, remaining_total = remaining_total + 10000
           where id = $1`,
          [ids.contractA],
        ),
        "RS412",
        "условия после отправки на подпись не меняются",
      );
    });
  });

  it("у подписанного договора не меняются ни даты, ни суммы платежей, ни товары (Ш-1)", async () => {
    await step(async (c) => {
      await expectPgError(
        c.query(
          "update installments set due_date = due_date + 30 where contract_id = $1 and seq = 1",
          [ids.contractA],
        ),
        "RS412",
        "после отправки договора на подпись не меняется",
      );
    });
    await step(async (c) => {
      // Переложить сумму между платежами — итог тот же, но график другой.
      await expectPgError(
        c.query(
          "update installments set amount = amount + case seq when 1 then 100 when 2 then -100 end where contract_id = $1 and seq in (1, 2)",
          [ids.contractA],
        ),
        "RS412",
        "после отправки договора на подпись не меняется",
      );
    });
    await step(async (c) => {
      await expectPgError(
        c.query(
          "insert into installments (contract_id, seq, due_date, amount) values ($1, 7, '2027-06-05', 100)",
          [ids.contractA],
        ),
        "RS412",
        "после отправки договора на подпись не меняется",
      );
    });
    await step(async (c) => {
      await expectPgError(
        c.query("update contracts set first_due_date = first_due_date + 1 where id = $1", [
          ids.contractA,
        ]),
        "RS412",
        "условия после отправки на подпись не меняются",
      );
    });
    await step(async (c) => {
      await expectPgError(
        c.query("update contracts set status = 'draft' where id = $1", [ids.contractA]),
        "RS412",
        "невозможен",
      );
    });
  });

  it("списание уменьшает остаток, подписанная цена при этом не меняется", async () => {
    await step(async (c) => {
      await c.query(
        "update installments set waived_amount = 100000 where contract_id = $1 and seq = 6",
        [ids.contractA],
      );
      await c.query(
        "update contracts set waived_total = 100000, remaining_total = remaining_total - 100000 where id = $1",
        [ids.contractA],
      );
      const { rows } = await c.query<{ total_price: string; remaining_total: string }>(
        "select total_price::text, remaining_total::text from contracts where id = $1",
        [ids.contractA],
      );
      expect(rows[0]).toEqual({ total_price: "5246800", remaining_total: "4146800" });
    });
  });

  it("садака, обязывающее обещание и урбун в договоре — только в профиле AAOIFI", async () => {
    await step(async (c) => {
      await expectPgError(
        c.query(
          `insert into contracts (org_id, number, person_id, created_by, tariff_snapshot, cash_price,
             down_payment, financed_amount, markup_amount, total_price, installments_total, term_months,
             payment_day, first_due_date, remaining_total, clauses)
           select org_id, 'А-900001', person_id, created_by, '{}', cash_price, down_payment,
             financed_amount, markup_amount, total_price, installments_total, term_months, payment_day,
             first_due_date, remaining_total, '{"charity_pledge":{"amount":50000}}'
             from contracts where id = $1`,
          [ids.contractA],
        ),
        "P0001",
        "только в профиле AAOIFI",
      );
    });
  });
});

describe("мурабаха: сначала закупка, потом договор", () => {
  const activate = "update contracts set status = 'active', activated_at = now() where id = $1";
  const purchase = (receivedBy: string, mode: "strict" | "constructive") => ({
    text: `insert into murabaha_purchases (contract_id, supplier_name, purchase_price, paid_by_company,
             purchased_at, goods_received_at, received_by_user_id, receipt_mode)
           values ($1, 'Магазин-поставщик', 4599000, true, now() - interval '2 hours', now() - interval '1 hour', $2, $3)`,
    values: [ids.murabaha, receivedBy, mode],
  });

  it("мурабаха не активируется до покупки и получения товара компанией", async () => {
    await step(async (c) => {
      await expectPgError(c.query(activate, [ids.murabaha]), "P0001", "до покупки и получения");
    });
  });

  it("товар в мурабахе принимает только сотрудник компании", async () => {
    await step(async (c) => {
      await c.query(purchase(ids.stranger, "strict"));
      await expectPgError(c.query(activate, [ids.murabaha]), "P0001", "сотрудник компании");
    });
  });

  it("«конструктивное» владение в шафиитском профиле запрещено", async () => {
    await step(async (c) => {
      await c.query(purchase(ids.ownerA, "constructive"));
      await expectPgError(c.query(activate, [ids.murabaha]), "P0001", "только в профиле AAOIFI");
    });
  });

  it("договор не подписывается, пока покупатель не видел товар", async () => {
    await step(async (c) => {
      await c.query(purchase(ids.ownerA, "strict"));
      await expectPgError(c.query(activate, [ids.murabaha]), "P0001", "не видел товар");
    });
  });

  it("после закупки, приёмки компанией и осмотра товара покупателем мурабаха активируется", async () => {
    await step(async (c) => {
      await c.query(purchase(ids.ownerA, "strict"));
      await c.query(
        "update contracts set goods_inspected_at = now() - interval '10 minutes' where id = $1",
        [ids.murabaha],
      );
      await c.query(activate, [ids.murabaha]);
      const { rows } = await c.query<{ status: string }>(
        "select status from contracts where id = $1",
        [ids.murabaha],
      );
      expect(rows[0]?.status).toBe("active");
    });
  });
});

describe("просрочка", () => {
  it("статус «злостная просрочка» без причины отклонён", async () => {
    // Мимо функции отметки — страж (0031, RSD05); и даже с флагом функции схема
    // не примет отметку без причины (23514).
    await step(async (c) => {
      await expectPgError(
        c.query(
          "update contracts set delinquency_status = 'procrastinator', delinquency_set_at = now() where id = $1",
          [ids.contractA],
        ),
        "RSD05",
      );
    });
    await step(async (c) => {
      await c.query("select set_config('app.delinquency_fn', 'on', true)");
      await expectPgError(
        c.query(
          "update contracts set delinquency_status = 'procrastinator', delinquency_set_at = now() where id = $1",
          [ids.contractA],
        ),
        "23514",
      );
    });
  });
});

describe("журнал договора", () => {
  const addEvent = (type: string) => ({
    text: "insert into contract_events (contract_id, org_id, type, payload) values ($1, $2, $3, $4)",
    values: [
      ids.contractA,
      ids.orgA,
      type,
      JSON.stringify(type === "payment.confirmed" ? { amount: 710000 } : {}),
    ],
  });

  it("журнал — цепочка хэшей: вторая запись ссылается на первую", async () => {
    await step(async (c) => {
      await c.query(addEvent("contract.activated"));
      await c.query(addEvent("payment.confirmed"));
      const { rows } = await c.query<{
        type: string;
        hash: Buffer | null;
        prev_hash: Buffer | null;
      }>("select type, hash, prev_hash from contract_events where contract_id = $1 order by id", [
        ids.contractA,
      ]);
      const [first, second] = rows;
      expect(first?.prev_hash).toBeNull();
      expect(first?.hash).toHaveLength(32);
      expect(second?.prev_hash).toEqual(first?.hash);
    });
  });

  it("запись журнала нельзя изменить", async () => {
    await step(async (c) => {
      await c.query(addEvent("contract.activated"));
      await expectPgError(
        c.query("update contract_events set type = 'hacked' where contract_id = $1", [
          ids.contractA,
        ]),
        "P0001",
        "append-only",
      );
    });
  });

  it("запись журнала нельзя удалить", async () => {
    await step(async (c) => {
      await c.query(addEvent("contract.activated"));
      await expectPgError(
        c.query("delete from contract_events where contract_id = $1", [ids.contractA]),
        "P0001",
        "append-only",
      );
    });
  });
});
