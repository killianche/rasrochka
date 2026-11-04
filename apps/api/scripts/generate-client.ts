// Клиент API из OpenAPI (docs/10 §4.1, D-006):
//   pnpm api:generate — OpenAPI 3.1 из buildApp (без базы) → packages/api-client/openapi.json
//                       → Hey API → packages/api-client/src/generated;
//   pnpm api:check    — то же во временную папку и сравнение с текущими файлами:
//                       клиент не отстал от API и не правился руками.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@hey-api/openapi-ts";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { createPool } from "../src/db/pool";

const CLIENT_DIR = fileURLToPath(new URL("../../../packages/api-client/", import.meta.url));

/** OpenAPI из того же buildApp, что обслуживает запросы. Пул ленивый: в базу не ходим. */
export async function buildOpenApi(): Promise<unknown> {
  const config = loadConfig({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: "postgres://app_api:unused@127.0.0.1:1/unused",
    JWT_SECRET: "openapi-generation-only-secret-0000000000",
    OTP_SECRET: "openapi-generation-only-secret-1111111111",
    // Адрес демо-кода второго шага есть только в демо; в описании API он
    // нужен, чтобы веб умел его показать. Рабочий сервер его не регистрирует.
    TOTP_DEMO_ON_SCREEN: "1",
    DEMO_LOGIN: "1",
  });
  const pool = createPool(config.DATABASE_URL);
  const app = buildApp({ config, pool });
  try {
    await app.ready();
    return app.swagger();
  } finally {
    await app.close();
    await pool.end();
  }
}

/** Пишет openapi.json и src/generated в папку пакета (или её копию для проверки). */
export async function generateClient(targetDir: string): Promise<void> {
  const specPath = join(targetDir, "openapi.json");
  await writeFile(specPath, `${JSON.stringify(await buildOpenApi(), null, 2)}\n`);
  await createClient({
    input: specPath,
    output: {
      path: join(targetDir, "src/generated"),
      // Одинаковый вывод в пакете и во временной папке: настройки TS берём из пакета.
      tsConfigPath: join(CLIENT_DIR, "tsconfig.json"),
    },
    plugins: [
      "@hey-api/client-fetch",
      "@hey-api/typescript",
      // zod/mini — та же проверка, но в разы легче в сборке приложений (Metro не
      // вырезает неиспользуемое из полного zod: 0,5 МБ в приложении покупателя, цикл 5).
      { name: "zod", compatibilityVersion: "mini" },
      // Ответы сверяются со схемами zod: сервер разошёлся с клиентом — ошибка, а не тихий мусор.
      { name: "@hey-api/sdk", validator: true },
      "@tanstack/react-query",
    ],
    logs: { level: "silent" },
  });
}

async function listFiles(dir: string, base = dir): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) =>
      e.isDirectory() ? listFiles(join(dir, e.name), base) : [relative(base, join(dir, e.name))],
    ),
  );
  return nested.flat().sort();
}

/** Различия между свежей генерацией и файлами пакета: пустой список — всё совпадает. */
export async function diffGenerated(freshDir: string): Promise<string[]> {
  const problems: string[] = [];
  const scopes = ["openapi.json", "src/generated"];
  for (const scope of scopes) {
    const fresh = scope.endsWith(".json")
      ? [scope]
      : (await listFiles(join(freshDir, scope))).map((f) => join(scope, f));
    const current = scope.endsWith(".json")
      ? [scope]
      : (await listFiles(join(CLIENT_DIR, scope))).map((f) => join(scope, f));
    for (const file of new Set([...fresh, ...current])) {
      const a = await readFile(join(freshDir, file), "utf8").catch(() => null);
      const b = await readFile(join(CLIENT_DIR, file), "utf8").catch(() => null);
      if (a === null) problems.push(`лишний файл: ${file}`);
      else if (b === null) problems.push(`нет файла: ${file}`);
      else if (a !== b) problems.push(`отличается: ${file}`);
    }
  }
  return problems;
}

const mode = process.argv[2];
if (mode === "generate") {
  await generateClient(CLIENT_DIR);
  console.log(`клиент сгенерирован: ${relative(process.cwd(), CLIENT_DIR)}`);
} else if (mode === "check") {
  const fresh = await mkdtemp(join(tmpdir(), "rasrochka-api-client-"));
  try {
    await generateClient(fresh);
    const problems = await diffGenerated(fresh);
    if (problems.length > 0) {
      console.error(
        `клиент API устарел — запустите pnpm api:generate:\n  ${problems.join("\n  ")}`,
      );
      process.exitCode = 1;
    } else {
      console.log("клиент API совпадает с OpenAPI");
    }
  } finally {
    await rm(fresh, { recursive: true, force: true });
  }
}
