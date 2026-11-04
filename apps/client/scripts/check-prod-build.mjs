// Рабочая сборка приложения покупателя без входа по демо-ссылке (D-077,
// дополнение E1.6). Вход покупателя по ссылке — отдельная страница демо
// (deploy/demo/client-demo), в приложении его нет вовсе. Проверка:
//   1. в исходниках приложения никто не зовёт demoLogin и нет маршрута demo;
//   2. веб-сборка (expo export) — без куска маршрута demo.
// Нашлось — ошибка `pnpm check`. Запуск: node apps/client/scripts/check-prod-build.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const hits = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

for (const dir of ["app", "src"]) {
  for (const file of walk(join(APP, dir))) {
    const rel = relative(APP, file);
    if (/(^|\/)demo(\/|\.|$)/.test(rel)) hits.push(`${rel}: маршрут или модуль demo`);
    if (
      /\.(tsx?|jsx?)$/.test(file) &&
      /\bdemoLogin\b|auth\/demo-login/.test(readFileSync(file, "utf8"))
    )
      hits.push(`${rel}: зовёт demoLogin`);
  }
}

const OUT = mkdtempSync(join(tmpdir(), "rasrochka-client-prod-"));
try {
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.EXPO_PUBLIC_DEMO_LOGIN;
  execFileSync("npx", ["expo", "export", "--platform", "web", "--output-dir", OUT], {
    cwd: APP,
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (const file of readdirSync(join(OUT, "_expo/static/js/web"))) {
    if (/^(demo|\[who\])/.test(file)) hits.push(`сборка: кусок маршрута ${file}`);
  }
} finally {
  rmSync(OUT, { recursive: true, force: true });
}

if (hits.length > 0) {
  console.error(
    `check-prod-build (client): в приложении есть вход по демо-ссылке:\n  ${hits.join("\n  ")}`,
  );
  process.exitCode = 1;
} else {
  console.log("check-prod-build (client): в рабочей сборке приложения входа по демо-ссылке нет");
}
