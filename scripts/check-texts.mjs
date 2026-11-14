// Проверка «правки — в одном месте» (D-073), часть pnpm check:
//   1. русский текст в .ts/.tsx вне каталога packages/texts;
//   2. в вебе — цвет или размер мимо токенов (#fff, rgb(), произвольное
//      значение Tailwind вида text-[13px]);
//   3. запрещённые слова (кредит, процент, …) в каталоге текстов;
//   4. угрозы и давление (суд, коллектор, штраф, «должник»…) в текстах,
//      которые читает покупатель: ru/buyer.ts, ru/delinquency.ts, ru/reminders.ts,
//      ru/notifications.ts (напоминания покупателю, E1.7),
//      сайт и удаление аккаунта: ru/site.ts, ru/account.ts, ru/legal.ts;
//   5. сайт (apps/site): текст, цвет и размер — только каталог и токены.
//      Список — THREAT_WORDS_RE в packages/rules/src/words.ts (читается оттуда).
// Не считаются: комментарии, тесты, тексты для разработчика — аргументы
// new Error(…) и журнала, summary/description/example в описании OpenAPI,
// SQL в sql`…`. Исключения по файлу — ALLOW ниже, с причиной.
//
//   node scripts/check-texts.mjs            — весь проект
//   node scripts/check-texts.mjs apps/web   — только эта папка (для правок по частям)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCOPES = [
  "apps/web/src",
  "apps/api/src",
  "apps/client/app",
  "apps/client/src",
  "apps/business/app",
  "packages/ui-native/src",
  "packages/core/src",
  "packages/contracts/src",
  "packages/rules/src",
  "packages/views/src",
  // Сайт (1.21): страницы собираются из каталога — своих слов в коде нет.
  "apps/site/src",
];
const CATALOG = "packages/texts/src";

/** Файлы, где русский текст — не интерфейс. Причина обязательна. */
const ALLOW = {
  "apps/api/src/catalog-import/columns.ts":
    "словарь заголовков колонок Excel для распознавания файла — вход, а не вывод",
  "apps/api/src/client-import/columns.ts":
    "словарь заголовков колонок тетради (перенос клиентов, E2.5) — вход, а не вывод",
  "apps/api/src/client-import/sample.ts":
    "выдуманная тетрадь магазина для демо (E2.5) — данные сида, не текст интерфейса",
  "packages/rules/src/words.ts": "сам список запрещённых слов",
  "packages/rules/src/client-qr.ts":
    "раскладка ЙЦУКЕН для перевода кода ручного сканера (E2.8, D-123) — вход, а не текст",
  "packages/rules/src/passport-scan.ts":
    "ярлыки страниц паспорта и буквы-двойники для разбора распознанного текста (D-136) — вход, а не текст",
  "packages/rules/src/contracts.ts":
    "регулярные выражения запрещённых товаров (HAL-06) и буква номера договора — правило, а не текст",
  "apps/api/src/config.ts":
    "ошибки настройки сервера — для того, кто его запускает, не для пользователя",
  "apps/api/src/db/rls.ts": "проверка роли базы при запуске — сообщения для оператора",
  "apps/api/src/server.ts": "сообщения запуска сервера — для оператора",
  "apps/api/src/demo/people.ts":
    "выдуманные люди и магазины демо (D-077) — данные сида, не текст интерфейса",
  "packages/ui-native/src/gallery/UiGallery.tsx":
    "витрина компонентов для разработчика (/dev/ui), выдуманные примеры",
  "packages/ui-native/src/gallery/demo.ts": "выдуманные данные витрины компонентов",
  "apps/web/src/features/dev/ui-page.tsx":
    "витрина компонентов веба для разработчика (/dev/ui, только демо-сборка), выдуманные примеры",
  "packages/ui-native/src/contracts/index.ts": "правила проверки, а не текст интерфейса",
};

const CYRILLIC = /[А-Яа-яЁё]/;
const FORBIDDEN =
  /кредит|(?<![а-яё])за[её]м|(?<![а-яё])займ|процент|(?<![а-яё])ставк[а-яё]*|переплат[а-яё]*|(?<![а-яё])пен(?:я|и|ю|ей|е|ям|ями|ях)(?![а-яё])/gi;
const DEV_PROPS = new Set(["summary", "description", "example", "title"]);
const LOG_CALL =
  /(^|\.)(log|logger|console)\.(trace|debug|info|warn|error|fatal)$|^(console)\.\w+$/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "generated", "test", "dist", ".expo"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(e.name))
      out.push(p);
  }
  return out;
}

/** Узел внутри свойства schema: маршрута Fastify (описание OpenAPI). */
function inOpenApi(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isPropertyAssignment(p) && p.name.getText() === "schema") return true;
  }
  return false;
}

/** Литерал — текст для разработчика (ошибка, журнал, описание API, SQL)? */
function isDevText(node) {
  for (let p = node.parent, child = node; p; child = p, p = p.parent) {
    // Встроенные ошибки — для разработчика. Если экран показывает error.message,
    // бросайте свою (CoreError, PhotoError, SheetError): их проверка видит.
    // ProviderError — ответ провайдера оплаты для журнала (D-135), на экран не идёт.
    if (
      ts.isNewExpression(p) &&
      /^(Error|TypeError|RangeError|SyntaxError|SecretBoxError|ProviderError|ProviderAuthError)$/.test(
        p.expression.getText(),
      )
    )
      return true;
    if (ts.isCallExpression(p) && LOG_CALL.test(p.expression.getText())) return true;
    if (ts.isTaggedTemplateExpression(p) && p.tag.getText() === "sql") return true;
    // Нормализация текста (ё → е): шаблон .replace — первый аргумент; замена
    // (второй) может попасть на экран и проверяется.
    if (
      ts.isCallExpression(p) &&
      ts.isPropertyAccessExpression(p.expression) &&
      /^replace(All)?$/.test(p.expression.name.text) &&
      p.arguments[0] === child
    )
      return true;
    // summary/description/example/title — только в описании OpenAPI (schema:
    // маршрута, маршруты и описание API в apps/api/src). В остальном коде
    // title: — заголовок экрана, он идёт в каталог.
    if (
      ts.isPropertyAssignment(p) &&
      child === p.initializer &&
      DEV_PROPS.has(p.name.getText()) &&
      (inOpenApi(p) || /apps\/api\/src\/(app\.ts|routes\/)/.test(p.getSourceFile().fileName))
    )
      return true;
    if (
      ts.isCallExpression(p) &&
      ts.isPropertyAccessExpression(p.expression) &&
      ["meta", "describe"].includes(p.expression.name.text)
    )
      return true;
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isFunctionLike(p)) return false;
  }
  return false;
}

const isText = (n) =>
  ts.isJsxText(n) ||
  ts.isStringLiteral(n) ||
  ts.isNoSubstitutionTemplateLiteral(n) ||
  ts.isTemplateHead(n) ||
  ts.isTemplateMiddle(n) ||
  ts.isTemplateTail(n);

function literals(file, visit) {
  const text = fs.readFileSync(file, "utf8");
  const src = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  (function v(n) {
    if (isText(n)) visit(n, src);
    ts.forEachChild(n, v);
  })(src);
  return text;
}

const problems = [];
const at = (file, src, node) =>
  `${path.relative(ROOT, file)}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
const show = (s) => JSON.stringify(s.trim().replace(/\s+/g, " ").slice(0, 70));

const only = process.argv[2] ? path.resolve(ROOT, process.argv[2]) : null;
const inScope = (f) => only === null || f.startsWith(only);

// 1. Русский текст вне каталога.
for (const scope of SCOPES) {
  for (const file of walk(path.join(ROOT, scope)).filter(inScope)) {
    if (ALLOW[path.relative(ROOT, file)]) continue;
    literals(file, (node, src) => {
      if (CYRILLIC.test(node.text) && !isDevText(node)) {
        problems.push(`${at(file, src, node)}  текст вне каталога: ${show(node.text)}`);
      }
    });
  }
}

// 1б. Вне .ts/.tsx: название приложения в index.html веба и в app.config.ts
// приложений (Expo читает конфиг до сборки, каталог туда не подключить).
// Сверяем, что там стоит то же название, что в каталоге (t.domain.appName).
{
  const catalog = fs.readFileSync(path.join(ROOT, CATALOG, "ru/domain.ts"), "utf8");
  const appName = /appName: "([^"]+)"/.exec(catalog)?.[1];
  for (const f of [
    "apps/web/index.html",
    "apps/client/app.config.ts",
    "apps/business/app.config.ts",
  ]) {
    const file = path.join(ROOT, f);
    if (!inScope(file) || !fs.existsSync(file)) continue;
    if (appName === undefined || !fs.readFileSync(file, "utf8").includes(appName)) {
      problems.push(`${f}  название приложения не совпадает с t.domain.appName («${appName}»)`);
    }
  }
}

// 2. Веб: цвет и размер только из токенов.
// Произвольное значение Tailwind с числом или цветом: text-[13px], min-h-[112px],
// bg-[#fff]. Через токены — можно: w-[calc(100%-2*var(--space-lg))].
const ARBITRARY = /(?:^|[\s"'`:])[a-z][a-z-]*-\[([^\]\s]+)\]/g;
const RAW_VALUE = /\d(?:px|ch|rem|em|dvh|vh|vw|svh)\b|#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i;
const rawArbitrary = (text) =>
  [...text.matchAll(ARBITRARY)].some((m) => RAW_VALUE.test(m[1]) && !m[1].includes("var(--"));
const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/;
for (const file of walk(path.join(ROOT, "apps/web/src")).filter(inScope)) {
  literals(file, (node, src) => {
    if (isDevText(node)) return;
    if (rawArbitrary(node.text))
      problems.push(`${at(file, src, node)}  значение мимо токенов: ${show(node.text)}`);
    else if (COLOR.test(node.text))
      problems.push(`${at(file, src, node)}  цвет мимо токенов: ${show(node.text)}`);
  });
}
for (const css of fs.readdirSync(path.join(ROOT, "apps/web/src/styles"))) {
  const file = path.join(ROOT, "apps/web/src/styles", css);
  // Только сами стили: в styles/fonts лежат файлы шрифта.
  if (!css.endsWith(".css") || !inScope(file)) continue;
  fs.readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .split("\n")
    .forEach((line, i) => {
      if (COLOR.test(line))
        problems.push(`${path.relative(ROOT, file)}:${i + 1}  цвет мимо токенов: ${show(line)}`);
    });
}

// 2а. Сайт (1.21): цвет только из токенов — в коде и в site.css; размеры в
// CSS — только переменные токенов (кроме линии 1px).
const SITE_RAW = /\d(?:px|rem|em|pt)\b/;
for (const file of walk(path.join(ROOT, "apps/site/src")).filter(inScope)) {
  literals(file, (node, src) => {
    if (isDevText(node)) return;
    if (COLOR.test(node.text))
      problems.push(`${at(file, src, node)}  цвет мимо токенов: ${show(node.text)}`);
  });
}
if (fs.existsSync(path.join(ROOT, "apps/site/src"))) {
  for (const css of fs.readdirSync(path.join(ROOT, "apps/site/src"))) {
    const file = path.join(ROOT, "apps/site/src", css);
    if (!css.endsWith(".css") || !inScope(file)) continue;
    fs.readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
      .split("\n")
      .forEach((line, i) => {
        const at = `${path.relative(ROOT, file)}:${i + 1}`;
        if (COLOR.test(line)) problems.push(`${at}  цвет мимо токенов: ${show(line)}`);
        else if (SITE_RAW.test(line.replace(/\b1px\b/g, "")) && !/@media/.test(line))
          problems.push(`${at}  размер мимо токенов: ${show(line)}`);
      });
  }
}

// 2б. Приложения (Expo): цвет только из токенов (@rasrochka/tokens, тема
// UI-кита) — как в вебе и в packages/ui-native (контракт цветов, цикл 5).
const APP_DIRS = ["apps/client/app", "apps/client/src", "apps/business/app"];
for (const dir of APP_DIRS) {
  const root = path.join(ROOT, dir);
  if (!fs.existsSync(root)) continue;
  for (const file of walk(root).filter(inScope)) {
    literals(file, (node, src) => {
      if (isDevText(node)) return;
      if (COLOR.test(node.text))
        problems.push(`${at(file, src, node)}  цвет мимо токенов: ${show(node.text)}`);
    });
  }
}

// 3. Каталог и приложения: запрещённые слова (в приложениях текста быть не
// должно вовсе — но слово, пролезшее мимо каталога, ловится и здесь).
for (const file of [CATALOG, ...APP_DIRS]
  .map((d) => path.join(ROOT, d))
  .filter((d) => fs.existsSync(d))
  .flatMap((d) => walk(d))
  .filter(inScope)) {
  literals(file, (node, src) => {
    for (const m of node.text.matchAll(FORBIDDEN)) {
      problems.push(`${at(file, src, node)}  запрещённое слово «${m[0]}»: ${show(node.text)}`);
    }
  });
}

// 4. Угрозы в текстах покупателю — тот же список, что у сервера (words.ts).
const WORDS_SRC = fs.readFileSync(path.join(ROOT, "packages/rules/src/words.ts"), "utf8");
const THREAT_SRC = /export const THREAT_WORDS_RE =\s*\/(.+)\/([a-z]*);/.exec(WORDS_SRC);
if (THREAT_SRC === null) {
  problems.push("packages/rules/src/words.ts  нет THREAT_WORDS_RE — проверка угроз не работает");
} else {
  const THREATS = new RegExp(THREAT_SRC[1], THREAT_SRC[2]);
  // Покупатель читает и сайт, и экран удаления, и правовые тексты (цикл 9).
  for (const rel of [
    "ru/buyer.ts",
    "ru/delinquency.ts",
    "ru/reminders.ts",
    "ru/notifications.ts",
    "ru/site.ts",
    "ru/account.ts",
    "ru/legal.ts",
  ]) {
    const file = path.join(ROOT, CATALOG, rel);
    if (!fs.existsSync(file) || (only && !file.startsWith(only))) continue;
    literals(file, (node, src) => {
      for (const m of node.text.matchAll(THREATS)) {
        problems.push(`${at(file, src, node)}  угроза или давление «${m[0]}»: ${show(node.text)}`);
      }
    });
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\ncheck-texts: ${problems.length} нарушений. Тексты — в packages/texts (D-073), цвета и размеры — токены packages/tokens.`,
  );
  process.exit(1);
}
console.log(`check-texts: чисто (${only ? path.relative(ROOT, only) : "весь проект"})`);
