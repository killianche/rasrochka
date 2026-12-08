// Рабочая сборка приложения магазина без входа по демо-ссылке и без «Представить,
// что нет сети» (цикл 13). Вход по ссылке — отдельная страница демо
// (deploy/demo/business-demo), в приложении его нет. Проверка:
//   1. в исходниках приложения никто не зовёт demoLogin и нет маршрута demo;
//   2. веб-сборка (expo export) — без куска маршрута demo.
// Нашлось — ошибка `pnpm check`. Запуск: node apps/business/scripts/check-prod-build.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
// Метка переключателя «Представить, что нет сети» (testID в more.tsx): тексты
// каталога в сборке есть всегда, а сам переключатель — только в демо.
const DEMO_OFFLINE = "demo-offline-switch";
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

const OUT = mkdtempSync(join(tmpdir(), "rasrochka-business-prod-"));
try {
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.EXPO_PUBLIC_DEMO_LOGIN;
  delete env.EXPO_PUBLIC_DEMO;
  delete env.EXPO_PUBLIC_PREVIEW_ACCOUNTS;
  execFileSync("npx", ["expo", "export", "--platform", "web", "--output-dir", OUT], {
    cwd: APP,
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (const file of readdirSync(join(OUT, "_expo/static/js/web"))) {
    if (/^(demo|\[who\])/.test(file)) hits.push(`сборка: кусок маршрута ${file}`);
    // Переключатель «нет сети» есть только в демо: в рабочей сборке его текста быть не должно.
    const bundle = readFileSync(join(OUT, "_expo/static/js/web", file), "utf8");
    if (bundle.includes("preview-account-choice")) hits.push(`сборка: учебный вход в ${file}`);
    if (bundle.includes(DEMO_OFFLINE)) {
      hits.push(`сборка: переключатель демо «${DEMO_OFFLINE}» в ${file}`);
    }
  }
} finally {
  rmSync(OUT, { recursive: true, force: true });
}

if (hits.length > 0) {
  console.error(
    `check-prod-build (business): в приложении есть вход по демо-ссылке:\n  ${hits.join("\n  ")}`,
  );
  process.exitCode = 1;
} else {
  console.log(
    "check-prod-build (business): в рабочей сборке приложения магазина нет входа по демо-ссылке и переключателя «нет сети»",
  );
}
