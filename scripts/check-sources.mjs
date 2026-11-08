// Одно место для значений, которые нельзя повторять (D-073, цикл 6). Сейчас —
// бизнес-часовой пояс: он записан только в packages/rules/src/business-time.ts
// (BUSINESS_TIME), база берёт его из app_business_tz() — тело пишет
// runMigrations из правил. Любой пояс IANA («Europe/…», «Asia/…») в коде вне
// этого файла — ошибка: значит, кто-то снова завёл свой «сегодня».
//
// Миграции 0000–0021 — применённая история, их не правят: пояс из них убран
// миграцией 0022 (функции переписаны), это проверяет тест API rules-sync.
//
// Второе правило (цикл 7, D-083): график (`installments`) и операции над
// договором (`contract_adjustments`) пишут только функции базы из миграций —
// там стражи «долг не растёт». `insert into` / `update` этих таблиц (SQL и
// drizzle `.insert(installments)` / `.update(installments)`) в коде вне
// db/migrations — ошибка. Тесты — можно: они доказывают, что база откажет.
// Демо-сид моделирует «прошло время» мимо заморозки — только в
// apps/api/scripts/demo-seed.ts и только строкой с пометкой `direct-write: демо`.
//
// Третье правило (цикл 8, D-085): заявление «трудно платить»
// (`hardship_requests`) и отметку просрочки (`contracts.delinquency_status`,
// `_reason`, `_set_at`) пишут только функции базы 0031 (client_hardship_request,
// org_hardship_decline, contract_delinquency_set). Вставка, правка и удаление
// заявления и присваивание полей отметки в коде вне миграций — ошибка.
//
// Четвёртое правило (цикл 9, разбор «Деньги сходятся везде»): деньги в любом
// виде (экран, PDF, выгрузка, текст напоминания) показывает одна функция ядра —
// formatRub / rubInputText / groupDigits из packages/core/src/format.ts.
// Intl.NumberFormat, toLocaleString и toFixed(2) в коде продукта (apps, packages,
// кроме тестов и разовых скриптов) — ошибка: значит, завели второе форматирование.
//
// Пятое правило (цикл 10, «Поля и формы»): поле формы рисует один набор —
// веб: apps/web/src/components/ui (field.tsx), сайт: apps/site/src/fields.ts,
// приложения: packages/ui-native. Голые <input>, <select>, <textarea> в вебе и
// на сайте и `TextInput` из react-native в приложениях вне набора — ошибка:
// значит, у поля снова свой вид и своя высота.
//
// Шестое правило (цикл 12, «Главное видно»): иконки — один набор через одну
// обёртку. Прямой импорт из "lucide-react" / "lucide-react-native" — только в
// реестрах apps/web/src/components/ui/icons.ts и
// packages/ui-native/src/components/icons.ts; экраны берут иконку оттуда (или по
// имени из карты packages/rules). Объёмные картинки (*.webp, *.png из набора) —
// только через @rasrochka/illustrations: файл картинки, подключённый мимо пакета,
// — второй источник, его не найдёт список «картинка → где используется».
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
/** Прямая запись в график и операции договора (D-083). */
const DIRECT_WRITE = [
  /\b(insert\s+into|update)\s+(public\.)?(installments|contract_adjustments)\b/gi,
  /\.(insert|update)\(\s*([\w$]+\.)?(installments|contractAdjustments)\s*\)/g,
  /\b(insert\s+into|update)\s+("?public"?\.)?"(installments|contract_adjustments)"/gi,
];
/** Прямая запись заявления «трудно платить» и отметки просрочки (D-085). */
const HARDSHIP_WRITE = [
  /\b(insert\s+into|update|delete\s+from)\s+("?public"?\.)?"?hardship_requests"?/gi,
  /\.(insert|update|delete)\(\s*([\w$]+\.)?hardshipRequests\s*\)/g,
  /\b(set|,)\s*"?delinquency_(status|reason|set_at)"?\s*=(?!=)/gi,
  /\.set\(\s*\{[^}]*\bdelinquency(Status|Reason|SetAt)\b/g,
];
const DIRECT_WRITE_DEMO = new Set([
  "apps/api/scripts/demo-seed.ts",
  // Разбор цикла 9: сверка денег на демо — «прошло время» так же, как в сиде.
  "apps/api/scripts/reconcile-demo.ts",
]);
const DIRECT_WRITE_MARK = "direct-write: демо";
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

const MONEY_SOURCE = "packages/core/src/format.ts";
const PRODUCT_CODE =
  /^(apps\/[^/]+\/(src|app)|packages\/[^/]+\/src)\/.+\.(ts|tsx|js|jsx|mjs|astro)$/;
const OWN_MONEY = /\bIntl\.NumberFormat\b|\.toLocaleString\(|\.toFixed\(2\)/g;

const BARE_FIELD = /<(input|select|textarea)\b/g;
const BARE_FIELD_SCOPE = /^apps\/(web|site)\/src\/.+\.(tsx?|jsx?|mjs)$/;
const FIELD_KIT = /^(apps\/web\/src\/components\/ui\/|apps\/site\/src\/fields\.ts$)/;
const NATIVE_INPUT = /\bTextInput\b/g;
const NATIVE_SCOPE =
  /^(apps\/(client|business)\/(src|app)|packages\/(?!ui-native\/)[^/]+\/src)\/.+\.(tsx?|jsx?)$/;

const LUCIDE_IMPORT =
  /from\s+["'](lucide-react(?:-native)?)(?:\/[^"']*)?["']|require\(\s*["']lucide-react/g;
const ICON_REGISTRY = new Set([
  "apps/web/src/components/ui/icons.ts",
  "packages/ui-native/src/components/icons.ts",
]);
const ART_IMPORT =
  /(?:from\s+|require\(\s*)["'][^"']*\/(?:illustrations\/)?files\/[a-z-]+\.(?:webp|png)["']/g;
const ART_SOURCE = /^packages\/illustrations\/src\//;

const only = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;
const problems = [];
for (const file of files(path.relative(ROOT, only) || ".")) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (rel === SOURCE || FROZEN.test(rel) || rel === "pnpm-lock.yaml") continue;
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const checkToday = !TODAY_FROZEN.test(rel) && !isTest(rel) && rel !== "scripts/check-sources.mjs";
  const checkWrites =
    !rel.startsWith("db/migrations/") && !isTest(rel) && rel !== "scripts/check-sources.mjs";
  lines.forEach((line, i) => {
    if (checkWrites) {
      const marked =
        DIRECT_WRITE_DEMO.has(rel) &&
        [line, lines[i - 1] ?? "", lines[i - 2] ?? ""].some((l) => l.includes(DIRECT_WRITE_MARK));
      for (const re of DIRECT_WRITE) {
        for (const m of line.matchAll(re)) {
          if (!marked) {
            problems.push(
              `${rel}:${i + 1}  «${m[0]}»: график и операции договора пишут только функции базы (миграции, D-083)`,
            );
          }
        }
      }
      for (const re of HARDSHIP_WRITE) {
        for (const m of line.matchAll(re)) {
          problems.push(
            `${rel}:${i + 1}  «${m[0]}»: заявление «трудно платить» и отметку просрочки пишут только функции базы (0031, D-085)`,
          );
        }
      }
    }
    if (PRODUCT_CODE.test(rel) && rel !== MONEY_SOURCE && !isTest(rel)) {
      for (const m of line.matchAll(OWN_MONEY)) {
        problems.push(
          `${rel}:${i + 1}  «${m[0]}»: деньги и числа показывает одна функция — formatRub / rubInputText / groupDigits (packages/core)`,
        );
      }
    }
    if (BARE_FIELD_SCOPE.test(rel) && !FIELD_KIT.test(rel) && !isTest(rel)) {
      for (const m of line.matchAll(BARE_FIELD)) {
        problems.push(
          `${rel}:${i + 1}  «${m[0]}»: поле формы — из набора (apps/web/src/components/ui/field.tsx, на сайте — apps/site/src/fields.ts)`,
        );
      }
    }
    if (NATIVE_SCOPE.test(rel) && !isTest(rel)) {
      for (const m of line.matchAll(NATIVE_INPUT)) {
        problems.push(
          `${rel}:${i + 1}  «${m[0]}»: поле в приложении — из packages/ui-native (Input, Select, DateField, Stepper, TextArea)`,
        );
      }
    }
    if (PRODUCT_CODE.test(rel) && !ICON_REGISTRY.has(rel) && !isTest(rel)) {
      for (const m of line.matchAll(LUCIDE_IMPORT)) {
        problems.push(
          `${rel}:${i + 1}  «${m[0]}»: иконка — через обёртку (веб: @/components/ui/icons и <Icon>, приложения: icons из packages/ui-native)`,
        );
      }
    }
    if (PRODUCT_CODE.test(rel) && !ART_SOURCE.test(rel)) {
      for (const m of line.matchAll(ART_IMPORT)) {
        problems.push(
          `${rel}:${i + 1}  «${m[0]}»: объёмная картинка — только через @rasrochka/illustrations (список «картинка → где используется»)`,
        );
      }
    }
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
    `\ncheck-sources: ${problems.length} нарушений. Пояс и «сегодня» — BUSINESS_TIME, businessToday(), businessDay() из @rasrochka/rules; в SQL — app_business_today(), app_business_day(). График и операции договора — функциями базы (contract_restructure, contract_waive…); заявление и отметка просрочки — client_hardship_request, org_hardship_decline, contract_delinquency_set. Поля форм — components/ui/field.tsx, apps/site/src/fields.ts, packages/ui-native. Иконки — через реестры icons.ts, картинки — через @rasrochka/illustrations.`,
  );
  process.exit(1);
}
console.log(
  "check-sources: часовой пояс — только в packages/rules; график, операции, заявления и отметку просрочки пишет только база; деньги форматирует только packages/core; поля форм — только из набора; иконки — только через обёртку, картинки — только из общего набора",
);
