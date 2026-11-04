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
const CODE =
  /(\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|sql|sh|json|ya?ml|timer|service|html|css|env)|\/Caddyfile[^/]*|\.env[^/]*)$/;
// .claude, .agents — скилы агентов, не код продукта.
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".claude",
  ".agents",
  "dist",
  ".turbo",
  ".expo",
  "coverage",
  "shots",
]);
// Регистр не важен (PostgreSQL примет пояс и строчными буквами); «Etc/…» — только
// пояса GMT/UTC, иначе ловился бы путь «/etc/passwd».
const ZONE =
  /\b(?:(?:europe|asia|america|africa|australia|pacific|atlantic|indian)\/[a-z][a-z_+-]+|Etc\/(?:GMT|UTC|UCT)[+-]?\d*)/gi;
/**
 * «Сегодня» мимо бизнес-дня: день сервера в SQL и день по UTC в TypeScript.
 * В тестах можно (сравнивают с базой как есть), в миграциях 0000–0024 — история
 * (0022 и 0024 переписали функции на app_business_today()).
 */
const OWN_TODAY = [
  { re: /\bcurrent_date\b/gi, what: "current_date — день сервера; нужен app_business_today()" },
  {
    re: /\bnow\(\)\s*::\s*date\b/gi,
    what: "now()::date — день сервера; нужен app_business_today()",
  },
  {
    re: /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/g,
    what: "день по UTC; нужен businessToday() из @rasrochka/rules",
  },
];
const TODAY_FROZEN = /^db\/migrations\/00(0\d|1\d|2[0-4])_[a-z0-9_]+\.sql$/;
const isTest = (rel) => /(^|\/)(test|tests|__tests__)\/|\.test\.[a-z]+$/.test(rel);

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
  const checkToday = !TODAY_FROZEN.test(rel) && !isTest(rel) && rel !== "scripts/check-sources.mjs";
  lines.forEach((line, i) => {
    for (const m of line.matchAll(ZONE)) {
      problems.push(`${rel}:${i + 1}  часовой пояс «${m[0]}» вне ${SOURCE}`);
    }
    if (!checkToday) return;
    for (const { re, what } of OWN_TODAY) {
      for (const m of line.matchAll(re)) problems.push(`${rel}:${i + 1}  «${m[0]}»: ${what}`);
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
