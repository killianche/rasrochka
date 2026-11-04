// Одно место для значений, которые нельзя повторять (D-073, цикл 6). Сейчас —
// бизнес-часовой пояс: он записан только в packages/rules/src/business-time.ts
// (BUSINESS_TIME), база берёт его из app_business_tz() — тело пишет
// runMigrations из правил. Любой пояс IANA («Europe/…», «Asia/…») в коде вне
// этого файла — ошибка: значит, кто-то снова завёл свой «сегодня».
//
// Миграции 0000–0021 — применённая история, их не правят: пояс из них убран
// миграцией 0022 (функции переписаны), это проверяет тест API rules-sync.
//   node scripts/check-sources.mjs [путь]   — весь проект или только путь
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "packages/rules/src/business-time.ts";
const FROZEN = /^db\/migrations\/00(0\d|1\d|2[01])_[a-z0-9_]+\.sql$/;
const CODE = /\.(ts|tsx|js|mjs|cjs|sql|sh|json|ya?ml|timer|service|html|css)$/;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", ".turbo", ".expo", "coverage", "shots"]);
const ZONE =
  /\b(?:Europe|Asia|America|Africa|Australia|Pacific|Atlantic|Indian|Etc)\/[A-Z][A-Za-z_+-]+/g;

/** Файлы репозитория (в Git и новые, кроме игнорируемых) — не node_modules и не окружения. */
function files(under) {
  const out = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z", "--", under], {
    cwd: ROOT,
    maxBuffer: 64 * 1024 * 1024,
  }).toString("utf8");
  return out
    .split("\0")
    .filter((f) => f !== "" && CODE.test(f) && !f.split("/").some((d) => SKIP_DIRS.has(d)))
    .map((f) => path.join(ROOT, f))
    .filter((f) => fs.existsSync(f));
}

const only = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;
const problems = [];
for (const file of files(path.relative(ROOT, only) || ".")) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (rel === SOURCE || FROZEN.test(rel) || rel === "pnpm-lock.yaml") continue;
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(ZONE)) {
      problems.push(`${rel}:${i + 1}  часовой пояс «${m[0]}» вне ${SOURCE}`);
    }
  });
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\ncheck-sources: ${problems.length} нарушений. Пояс и «сегодня» — BUSINESS_TIME, businessToday(), businessDay() из @rasrochka/rules; в SQL — app_business_today(), app_business_day().`,
  );
  process.exit(1);
}
console.log("check-sources: часовой пояс — только в packages/rules");
