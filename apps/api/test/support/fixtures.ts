// Синтетические данные по docs/spec/verify-schema.test.sql: те же телефоны и
// суммы, чтобы сценарии можно было сверить со спецификацией построчно; id —
// настоящие UUID (версия 4): по ним API принимает их в адресе (матрица изоляции).
import { sql } from "drizzle-orm";
import type { Db } from "../../src/db/client";
import { contracts, installments, orgMembers, orgs, persons, users } from "../../src/db/schema";

/** Товар договора — на всю цену (база сверяет товары с ценой при подписи, 0015). */
const item = (contractId: string) =>
  sql`insert into contract_items (contract_id, name, qty, unit_price, amount)
      values (${contractId}, 'Samsung Galaxy A55', 1, 4599000, 4599000)`;

export const ids = {
  ownerA: "00000000-0000-4000-8000-00000000000a",
  ownerB: "00000000-0000-4000-8000-00000000000b",
  clientUser: "00000000-0000-4000-8000-00000000000c",
  stranger: "00000000-0000-4000-8000-00000000000d",
  orgA: "10000000-0000-4000-8000-00000000000a",
  orgB: "10000000-0000-4000-8000-00000000000b",
  clientPerson: "20000000-0000-4000-8000-00000000000c",
  tariffA: "30000000-0000-4000-8000-00000000000a",
  contractA: "40000000-0000-4000-8000-00000000000a",
  murabaha: "40000000-0000-4000-8000-0000000000bb",
} as const;

/** Пример 2 из 04-installments-engine.md: 45 990 ₽, взнос 10 000, 6 мес, наценка 6 478. */
export const exampleContract = {
  cashPrice: 4599000n,
  downPayment: 1000000n,
  financedAmount: 3599000n,
  markupAmount: 647800n,
  totalPrice: 5246800n,
  installmentsTotal: 4246800n,
  termMonths: 6,
  paymentDay: 5,
  firstDueDate: "2026-12-05",
  remainingTotal: 4246800n,
} as const;

const schedule = [
  ["2026-12-05", 710000n],
  ["2027-01-05", 710000n],
  ["2027-02-05", 710000n],
  ["2027-03-05", 710000n],
  ["2027-04-05", 710000n],
  ["2027-05-05", 696800n],
] as const;

/**
 * Базовые данные: два магазина, клиент, посторонний, тариф, активный договор
 * магазина A с графиком из 6 платежей, владелец A — сотрудник своего магазина,
 * и договор мурабахи A, ждущий подписи. Пишет владелец схемы (RLS не действует).
 */
export async function seedBase(db: Db): Promise<void> {
  // Справочник городов заполняет миграция 0069 (Назрань — 1).
  await db.execute(
    sql`insert into cities (id, name) values (1, 'Назрань') on conflict (id) do nothing`,
  );
  await db.insert(users).values([
    { id: ids.ownerA, phone: "+79280000001" },
    { id: ids.ownerB, phone: "+79280000002" },
    { id: ids.clientUser, phone: "+79280000003" },
    { id: ids.stranger, phone: "+79280000004" },
  ]);
  await db.insert(orgs).values([
    { id: ids.orgA, kind: "store", name: "Электроника Назрань", status: "active" },
    { id: ids.orgB, kind: "store", name: "Мебель Магас", status: "active" },
  ]);
  await db.insert(persons).values({
    id: ids.clientPerson,
    userId: ids.clientUser,
    lastName: "Albakov",
    firstName: "Murad",
  });
  await db.execute(sql`
    insert into tariffs (id, org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp)
    values (${ids.tariffA}, ${ids.orgA}, 'Стандарт', 1000000, 100000000, '{3,6,12}', 'table',
            '{"3":1000,"6":1800,"12":3000}', 2000, 8000)`);
  // Договор и его график — одной транзакцией: в подписанный договор график
  // позже не добавить (0015, contract_children_frozen_guard).
  await db.transaction(async (tx) => {
    await tx.insert(contracts).values({
      id: ids.contractA,
      orgId: ids.orgA,
      number: "А-000001",
      personId: ids.clientPerson,
      createdBy: ids.ownerA,
      tariffId: ids.tariffA,
      tariffSnapshot: {},
      ...exampleContract,
      status: "active",
      activatedAt: new Date(),
    });
    await tx.insert(installments).values(
      schedule.map(([dueDate, amount], i) => ({
        contractId: ids.contractA,
        seq: i + 1,
        dueDate,
        amount,
      })),
    );
    await tx.execute(item(ids.contractA));
  });
  await db
    .insert(orgMembers)
    .values({ orgId: ids.orgA, userId: ids.ownerA, role: "owner", status: "active" });
  await db.transaction(async (tx) => {
    await tx.insert(contracts).values({
      id: ids.murabaha,
      orgId: ids.orgA,
      number: "М-000001",
      personId: ids.clientPerson,
      createdBy: ids.ownerA,
      tariffSnapshot: {},
      dealType: "murabaha",
      costPrice: 4599000n,
      ...exampleContract,
      status: "awaiting_signature",
    });
    await tx.insert(installments).values(
      schedule.map(([dueDate, amount], i) => ({
        contractId: ids.murabaha,
        seq: i + 1,
        dueDate,
        amount,
      })),
    );
    await tx.execute(item(ids.murabaha));
  });
}
