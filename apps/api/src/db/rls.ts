// Контекст RLS (docs/11-data-model.md §4). Каждый запрос API к таблицам
// магазина идёт в транзакции, которая сначала выставляет пользователя, магазин
// и поверхность. set_config(…, true) действует только до конца транзакции:
// соединение возвращается в пул чистым, и следующий запрос без контекста
// видит пусто, а не данные предыдущего.
import { sql } from "drizzle-orm";
import type pg from "pg";
import { z } from "zod";
import type { Db, DbTx } from "./client";

export const SURFACES = ["business", "client", "admin", "system"] as const;
export type Surface = (typeof SURFACES)[number];

export interface RlsContext {
  /** Пользователь из токена; null — нет (например, системная задача). */
  userId: string | null;
  /** Магазин сотрудника; для клиента — null. */
  orgId: string | null;
  surface: Surface;
  /**
   * Сессия входа: по ней база знает, подтвердил ли покупатель личность на
   * этом входе (D-079, 0020). Нет — пусто.
   */
  sessionId?: string | null;
}

// z.guid, а не z.uuid: база принимает любой uuid, а z.uuid отверг бы
// синтетические id вида 00000000-…-00000000000a (версия 0).
const contextSchema = z.object({
  userId: z.guid().nullable(),
  orgId: z.guid().nullable(),
  surface: z.enum(SURFACES),
  sessionId: z.guid().nullish(),
});

export class RlsContextError extends Error {
  override name = "RlsContextError";
}

/**
 * Выполнить fn в транзакции с контекстом RLS. Контекст проверяется до
 * обращения к базе: мусор в нём — ошибка программы, а не пустой ответ.
 */
export async function withRlsContext<T>(
  db: Db,
  context: RlsContext,
  fn: (tx: DbTx) => Promise<T>,
): Promise<T> {
  const valid = validContext(context);
  return db.transaction(async (tx) => {
    await setContext(tx, valid);
    return fn(tx);
  });
}

/**
 * Выставить контекст внутри уже открытой транзакции (например, в транзакции
 * обновления токена, где сначала читаются таблицы входа без RLS). Действует
 * до конца этой транзакции.
 */
export async function applyRlsContext(tx: DbTx, context: RlsContext): Promise<void> {
  await setContext(tx, validContext(context));
}

function validContext(context: RlsContext): RlsContext {
  const parsed = contextSchema.safeParse(context);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new RlsContextError(`Неверный контекст RLS: ${issues}`);
  }
  return parsed.data;
}

async function setContext(
  tx: DbTx,
  { userId, orgId, surface, sessionId }: RlsContext,
): Promise<void> {
  await tx.execute(sql`select
    set_config('app.user_id', ${userId ?? ""}, true),
    set_config('app.org_id', ${orgId ?? ""}, true),
    set_config('app.surface', ${surface}, true),
    set_config('app.session_id', ${sessionId ?? ""}, true)`);
}

/**
 * Чем опасна роль подключения для RLS. Пустой список — роль годится для API:
 * не суперпользователь, без BYPASSRLS и не владелец таблиц (владельца RLS не
 * ограничивает). Сервер с такой ролью не стартует.
 */
export async function checkDbRole(pool: pg.Pool): Promise<string[]> {
  const { rows } = await pool.query<{
    role: string;
    superuser: boolean;
    bypassrls: boolean;
    owned: string[];
  }>(
    `select r.rolname as role, r.rolsuper as superuser, r.rolbypassrls as bypassrls,
            coalesce((select array_agg(c.relname::text order by c.relname)
                        from pg_class c join pg_namespace n on n.oid = c.relnamespace
                       where n.nspname = 'public' and c.relkind in ('r', 'p')
                         and pg_has_role(current_user, c.relowner, 'USAGE')), '{}') as owned
       from pg_roles r
      where r.rolname = current_user`,
  );
  const row = rows[0];
  if (row === undefined) return ["не удалось прочитать роль подключения"];
  const problems: string[] = [];
  if (row.superuser) problems.push(`роль ${row.role} — суперпользователь: RLS на неё не действует`);
  if (row.bypassrls) problems.push(`роль ${row.role} с BYPASSRLS: RLS на неё не действует`);
  if (row.owned.length > 0) {
    const sample = row.owned.slice(0, 5).join(", ");
    const more = row.owned.length > 5 ? ` и ещё ${row.owned.length - 5}` : "";
    problems.push(
      `роль ${row.role} владеет таблицами (${sample}${more}): владельца RLS не ограничивает`,
    );
  }
  return problems;
}
