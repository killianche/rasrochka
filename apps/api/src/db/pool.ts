// Пул подключений к PostgreSQL. bigint из базы pg отдаёт строкой, Drizzle
// превращает её в BigInt. Глобальные парсеры типов здесь намеренно не
// трогаем: parseInt для int8 молча теряет копейки после 2^53.
import pg from "pg";

export interface PoolOptions {
  max?: number;
}

export function createPool(url: string, options: PoolOptions = {}): pg.Pool {
  return new pg.Pool({
    connectionString: url,
    max: options.max ?? 10,
    idleTimeoutMillis: 30_000,
    // Недоступная база — быстрый ответ 503, а не зависший запрос.
    connectionTimeoutMillis: 5_000,
    application_name: "rasrochka-api",
  });
}
