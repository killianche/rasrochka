// Ошибка PostgreSQL внутри обёрток (Drizzle заворачивает её в DrizzleQueryError.cause).
import { expect } from "vitest";

interface PgLikeError {
  code: string;
  message: string;
}

function findPgError(error: unknown): PgLikeError | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) {
      return { code, message: current.message };
    }
    current = current.cause;
  }
  return undefined;
}

/** SQLSTATE: 23514 — CHECK, 42501 — RLS/права, P0001 — raise exception в триггере. */
export async function expectPgError(
  action: Promise<unknown>,
  code: string,
  messagePart?: string,
): Promise<void> {
  const error = await action.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, "база должна была отклонить запрос").toBeDefined();
  const pgError = findPgError(error);
  expect(pgError?.code, String(error)).toBe(code);
  if (messagePart !== undefined) expect(pgError?.message).toContain(messagePart);
}
