// SQLSTATE ошибки PostgreSQL сквозь обёртки Drizzle (DrizzleQueryError.cause):
// функции базы отказывают своим кодом (RS404, RSP01…), маршрут переводит его
// в ответ API.
export function sqlState(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = current.cause;
  }
  return undefined;
}
