// Одноразовый PostgreSQL 17 на весь прогон тестов. Миграции применяются один
// раз в базу-шаблон; каждый тестовый файл копирует её (CREATE DATABASE … TEMPLATE),
// так файлы не мешают друг другу. Контейнер удаляется в teardown, а если прогон
// прервали — по сигналу, при выходе процесса или в начале следующего прогона.
import { execFile, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { runMigrations } from "../src/db/migrate";
import { PID_LABEL, processAlive, staleContainers, TEST_LABEL } from "./support/docker-cleanup";
import { TEST_TEMPLATE_DB, type TestPostgres, testDbUrl } from "./support/postgres";

const run = promisify(execFile);
const IMAGE = "postgres:17-alpine";

declare module "vitest" {
  export interface ProvidedContext {
    postgres: TestPostgres;
  }
}

/** Ждём, пока PostgreSQL примет TCP-подключение (во время initdb порт ещё закрыт). */
async function waitForPostgres(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 1_000 });
    try {
      await client.connect();
      await client.query("select 1");
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(250);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}

/** Контейнеры прерванных прогонов: процесс Vitest, который их поднял, уже мёртв. */
async function removeStaleContainers(): Promise<void> {
  const { stdout } = await run("docker", [
    "ps",
    "--all",
    "--filter",
    `label=${TEST_LABEL}`,
    "--format",
    `{{.ID}} {{.Label "${PID_LABEL}"}}`,
  ]);
  const stale = staleContainers(stdout, processAlive);
  if (stale.length > 0) await run("docker", ["rm", "--force", ...stale]);
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  await removeStaleContainers();
  const container = `rasrochka-api-test-${process.pid}-${randomBytes(3).toString("hex")}`;
  // Пароли случайные на каждый прогон: база живёт минуты и видна только с 127.0.0.1.
  const superPassword = randomBytes(12).toString("hex");
  const appPassword = randomBytes(12).toString("hex");
  await run("docker", [
    "run",
    "--detach",
    "--rm",
    "--name",
    container,
    "--label",
    TEST_LABEL,
    "--label",
    `${PID_LABEL}=${process.pid}`,
    "--env",
    `POSTGRES_PASSWORD=${superPassword}`,
    // Порт выбирает docker: свободный, только на 127.0.0.1.
    "--publish",
    "127.0.0.1::5432",
    "--tmpfs",
    "/var/lib/postgresql/data",
    IMAGE,
    // Для тестов надёжность записи на диск не нужна — так быстрее.
    "-c",
    "fsync=off",
    "-c",
    "synchronous_commit=off",
    "-c",
    "full_page_writes=off",
  ]);
  // Прервали прогон (Ctrl+C, kill) — teardown не случится; убираем контейнер сами.
  // В обработчиках выхода работает только синхронный код.
  const removeSync = () => {
    try {
      execFileSync("docker", ["rm", "--force", container], { stdio: "ignore" });
    } catch {
      // контейнера уже нет
    }
  };
  const onSignal = (signal: NodeJS.Signals) => {
    removeSync();
    process.exit(signal === "SIGINT" ? 130 : 143);
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  process.once("exit", removeSync);
  const remove = async () => {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    process.off("exit", removeSync);
    await run("docker", ["rm", "--force", container]).catch(() => undefined);
  };

  try {
    const { stdout } = await run("docker", ["port", container, "5432/tcp"]);
    const port = Number(stdout.trim().split("\n")[0]?.split(":").pop());
    if (!Number.isInteger(port)) throw new Error(`docker port вернул непонятное: ${stdout}`);

    const postgres: TestPostgres = {
      host: "127.0.0.1",
      port,
      superUser: "postgres",
      superPassword,
      appUser: "app_api",
      appPassword,
      template: TEST_TEMPLATE_DB,
    };
    const adminUrl = testDbUrl(postgres, "super", "postgres");
    await waitForPostgres(adminUrl, 60_000);

    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    try {
      await admin.query(`create database ${TEST_TEMPLATE_DB}`);
      await runMigrations({
        migrationUrl: testDbUrl(postgres, "super", TEST_TEMPLATE_DB),
        appRolePassword: appPassword,
      });
      // Шаблон закрыт для подключений: CREATE DATABASE … TEMPLATE не терпит чужих сессий.
      await admin.query(
        `alter database ${TEST_TEMPLATE_DB} with is_template true allow_connections false`,
      );
    } finally {
      await admin.end();
    }
    project.provide("postgres", postgres);
  } catch (error) {
    await remove();
    throw error;
  }
  return remove;
}
