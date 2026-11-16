// Страж RLS: правило «новая таблица с org_id без политики — дефект» (CLAUDE.md,
// docs/11 §4) проверяется по живой базе, а не на ревью. Исключения — явным
// списком с причиной; любая новая таблица без RLS роняет тест.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRlsContext } from "../src/db/rls";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";
import { seedEveryTable } from "./support/seed-every-table";

/** Таблицы без RLS — сознательно (docs/spec/schema.sql, раздел RLS). */
const WITHOUT_RLS: Record<string, string> = {
  users: "модуль входа работает с ней до появления контекста запроса",
  sessions: "модуль входа: вход и обновление токена — до контекста",
  devices: "модуль входа: регистрация push-токена своей сессии",
  otp_codes: "модуль входа: коды до появления пользователя",
  admin_totp_attempts: "модуль входа: попытки второго шага админа до контекста (0010)",
  app_clock:
    "служебная: какой бизнес-день пересчитан (0022); прав у app_api нет, пишут функции базы",
  legal_acceptances:
    "журнал «Принимаю» (0037): только id входа, документ и версия; прав у app_api нет, пишут и читают функции базы",
  account_deletions:
    "журнал удалений аккаунтов (0036): без личных данных; прав у app_api нет, пишут и читают функции базы",
};

/**
 * Таблицы под RLS, которые роль API не читает вовсе — только функции базы.
 * Проверка ниже: чтение под app_api — отказ в правах, а не пустой ответ.
 */
const API_CANNOT_READ: Record<string, string> = {
  hardship_requests:
    "объяснение покупателя личное: читают только функции 0031 (свой магазин, сам покупатель)",
  client_documents:
    "фото документов покупателя (D-049): список, просмотр с журналом и удаление — только функции 0045",
  product_requests:
    "заявки покупателей (D-107): подать, свои, входящие магазина и отметка — только функции 0056",
  category_filters:
    "фильтры разделов витрины (D-114): справочник площадки, читают только функции 0060",
  history_views:
    "открытые сводки истории (D-116): водяной знак и «Кто смотрел» — только функции 0061",
  person_scores:
    "рейтинг (D-117, D-119): покупателю не показываем, магазину — только уровень в сводке; функции 0062",
  person_score_history: "история рейтинга (D-117, D-119): пишут и читают только функции 0062",
  org_passport_entries:
    "магазин ввёл паспорт (D-119): пишет триггер на org_clients, читают только функции 0063",
  client_qr_tokens:
    "коды QR покупателя (D-123): только sha256; выдают, гасят и читают только функции 0067",
  client_qr_scans: "попытки скана QR (D-123): лимит и «Кто смотрел» — только функции 0067",
};

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
  await seedEveryTable(t.adminPool);
});

afterAll(async () => {
  await t.drop();
});

interface TableInfo {
  name: string;
  rls: boolean;
  policies: number;
  scoped: boolean;
}

async function publicTables(): Promise<TableInfo[]> {
  const { rows } = await t.adminPool.query<TableInfo>(
    `select c.relname as name, c.relrowsecurity as rls,
            (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies,
            exists (select 1 from pg_attribute a where a.attrelid = c.oid and not a.attisdropped
                      and a.attname in ('org_id', 'contract_id')) as scoped
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
      order by c.relname`,
  );
  return rows;
}

describe("страж RLS", () => {
  it("каждая таблица с org_id или contract_id — под RLS и с политиками", async () => {
    const holes = (await publicTables())
      .filter((table) => table.scoped && (!table.rls || table.policies === 0))
      .map((table) => table.name);
    expect(holes).toEqual([]);
  });

  it("без RLS только таблицы из явного списка исключений", async () => {
    const withoutRls = (await publicTables())
      .filter((table) => !table.rls)
      .map((table) => table.name)
      .sort();
    expect(withoutRls).toEqual(Object.keys(WITHOUT_RLS).sort());
  });

  it("у каждой таблицы под RLS — ограничения Б-1: заблокированный магазин не читает, приостановленный не пишет", async () => {
    // Политика считается, только если она ограничивающая и проверяет статус магазина.
    const { rows } = await t.adminPool.query<{ name: string; restrictive: string[] }>(
      `select c.relname as name,
              coalesce(array_agg(p.polname::text order by p.polname)
                         filter (where not p.polpermissive
                                   and coalesce(pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid))
                                       ~ 'app_org_(open|writable)'), '{}') as restrictive
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         left join pg_policy p on p.polrelid = c.oid
        where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
        group by c.relname`,
    );
    // audit_log — сознательно без ограничения (0010): запись «кто что смотрел» нужна и при «только чтении».
    const missing = rows
      .filter((r) => r.name !== "audit_log")
      .filter((r) =>
        ["delete", "insert", "open", "update"].some(
          (k) => !r.restrictive.includes(`${r.name}_org_${k}`),
        ),
      )
      .map((r) => r.name);
    expect(missing).toEqual([]);
  });

  it("у каждой таблицы под RLS есть хотя бы одна политика", async () => {
    const empty = (await publicTables())
      .filter((table) => table.rls && table.policies === 0)
      .map((table) => table.name);
    expect(empty).toEqual([]);
  });

  it("таблицы без права чтения у роли API — отказ в правах, а не пустой ответ", async () => {
    for (const name of Object.keys(API_CANNOT_READ)) {
      await expect(t.appPool.query(`select count(*) from ${name}`)).rejects.toMatchObject({
        code: "42501",
      });
    }
  });

  it("без контекста — пусто в каждой таблице под RLS (и данные там есть)", async () => {
    const tables = (await publicTables())
      .filter((table) => table.rls && !(table.name in API_CANNOT_READ))
      .map((table) => table.name);
    expect(tables.length).toBeGreaterThan(30);
    const leaks: string[] = [];
    const unseeded: string[] = [];
    for (const name of tables) {
      const total = await t.adminPool.query<{ n: number }>(
        `select count(*)::int as n from ${name}`,
      );
      if (total.rows[0]?.n === 0) unseeded.push(name);
      const seen = await t.appPool.query<{ n: number }>(`select count(*)::int as n from ${name}`);
      if (seen.rows[0]?.n !== 0) leaks.push(`${name}: ${seen.rows[0]?.n}`);
    }
    expect(unseeded, "в этих таблицах нет строк — проверка была бы пустой").toEqual([]);
    expect(leaks).toEqual([]);
  });

  it("поверхность system под app_api не видит ничего: фоновые задачи — только ролью app_system", async () => {
    const tables = (await publicTables())
      .filter((table) => table.rls && !(table.name in API_CANNOT_READ))
      .map((table) => table.name);
    const leaks = await withRlsContext(
      t.appDb,
      { userId: ids.ownerA, orgId: ids.orgA, surface: "system" },
      async (tx) => {
        const found: string[] = [];
        for (const name of tables) {
          const res = await tx.execute<{ n: number }>(
            sql.raw(`select count(*)::int as n from ${name}`),
          );
          if (res.rows[0]?.n !== 0) found.push(name);
        }
        return found;
      },
    );
    expect(leaks).toEqual([]);
  });

  it("новые таблицы не получают права app_api молча — только явным grant вместе с RLS", async () => {
    await t.adminPool.query("create table zz_rls_guard (id int primary key, org_id uuid)");
    try {
      const { rows } = await t.adminPool.query<{ select: boolean; insert: boolean }>(
        `select has_table_privilege('app_api', 'zz_rls_guard', 'select') as select,
                has_table_privilege('app_api', 'zz_rls_guard', 'insert') as insert`,
      );
      expect(rows[0]).toEqual({ select: false, insert: false });
    } finally {
      await t.adminPool.query("drop table zz_rls_guard");
    }
  });
});
