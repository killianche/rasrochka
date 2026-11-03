// Логи pino. Персональных данных в логах нет (docs/10-architecture.md §7):
// у запроса — путь без строки запроса (?phone=… остаётся за бортом), у ошибок
// базы — код, таблица, ограничение и текст запроса без значений параметров:
// PostgreSQL и Drizzle повторяют значения в тексте ошибки.
import { DrizzleQueryError } from "drizzle-orm";
import pg from "pg";
import { type DestinationStream, type Logger, pino } from "pino";
import type { Config } from "./config";

function dbErrorFields(error: pg.DatabaseError) {
  return {
    code: error.code,
    table: error.table,
    column: error.column,
    constraint: error.constraint,
    routine: error.routine,
    // P0001 — текст наших триггеров: номер договора, название магазина, без данных людей.
    message: error.code === "P0001" ? error.message : undefined,
  };
}

const MAX_CAUSE_DEPTH = 5;

/**
 * Ошибка для лога. Цепочка cause (и errors у AggregateError) разбирается этой же
 * функцией: стандартный сериализатор pino вывел бы тексты и стеки всех причин, а
 * у ошибки базы в тексте бывают значения параметров. Брошенное не-Error может
 * содержать что угодно — пишем только его тип.
 */
export function serializeError(error: unknown, depth = 0): unknown {
  if (depth > MAX_CAUSE_DEPTH) return { type: "…" };
  if (error instanceof DrizzleQueryError) {
    return {
      type: "DrizzleQueryError",
      query: error.query,
      cause: serializeError(error.cause, depth + 1),
    };
  }
  if (error instanceof pg.DatabaseError) {
    return { type: "DatabaseError", ...dbErrorFields(error) };
  }
  if (error instanceof Error) {
    const out: Record<string, unknown> = {
      type: error.name,
      message: error.message,
      stack: error.stack,
    };
    const { code, statusCode } = error as { code?: unknown; statusCode?: unknown };
    if (typeof code === "string") out.code = code;
    if (typeof statusCode === "number") out.statusCode = statusCode;
    if (error.cause !== undefined) out.cause = serializeError(error.cause, depth + 1);
    if (error instanceof AggregateError) {
      out.errors = error.errors.map((inner: unknown) => serializeError(inner, depth + 1));
    }
    return out;
  }
  return { type: error === null ? "null" : typeof error };
}

interface LoggedRequest {
  method: string;
  url: string;
  host?: string;
  ip?: string;
}

export function createLogger(
  config: Pick<Config, "LOG_LEVEL">,
  destination?: DestinationStream,
): Logger {
  return pino(
    {
      level: config.LOG_LEVEL,
      serializers: {
        err: serializeError,
        req: (request: LoggedRequest) => ({
          method: request.method,
          url: request.url.split("?")[0],
          host: request.host,
          remoteAddress: request.ip,
        }),
      },
    },
    destination,
  );
}
