// Drizzle поверх пула pg. Запросы к таблицам с RLS — только через withRlsContext.
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type pg from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
/** Транзакция Drizzle — то, что получает fn в withRlsContext. */
export type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function createDb(pool: pg.Pool): Db {
  return drizzle({ client: pool, schema });
}
