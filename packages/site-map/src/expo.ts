// Что на самом деле есть в приложении Expo Router: окна по файлам app/ и
// переходы по коду (clientHref / businessHref в файле окна, его _layout и во
// всём, что они импортируют из своего приложения). Это сверяется с реестром
// окон packages/rules/src/screens — карта не может разойтись с кодом.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

export interface ExpoApp {
  /** Папка приложения: apps/client. */
  root: string;
  /** Имя функции ссылок: clientHref (или несколько через «|»). */
  hrefFn: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Файл маршрута → адрес-шаблон: (tabs)/index.tsx → «/», contract/[id]/index.tsx → «/contract/$id». */
export function routePath(file: string): string {
  const segments = file
    .replace(/\.tsx?$/, "")
    .replace(/\.(web|native|ios|android)$/, "")
    .split("/")
    .filter((s) => !/^\(.*\)$/.test(s));
  if (segments.at(-1) === "index") segments.pop();
  return `/${segments.map((s) => s.replace(/^\[(\w+)\]$/, "$$$1")).join("/")}`;
}

/** Файлы окон приложения (без _layout, +not-found, +html), адрес → файл. */
export function routeFiles(app: ExpoApp): Map<string, string> {
  const appDir = join(app.root, "app");
  const routes = new Map<string, string>();
  for (const full of walk(appDir)) {
    const file = relative(appDir, full);
    const name = file.split("/").at(-1) ?? "";
    if (!/\.tsx?$/.test(name) || /^[_+]/.test(name)) continue;
    const path = routePath(file);
    if (!routes.has(path)) routes.set(path, full);
  }
  return routes;
}

const EXTENSIONS = [".tsx", ".ts", "/index.tsx", "/index.ts"];

/** Импорт своего приложения («@/x», «./x») → файл; пакеты — null. */
export function resolveImport(app: ExpoApp, from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(app.root, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  if (/\.tsx?$/.test(base) && existsSync(base)) return base;
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext;
  return null;
}

const IMPORT_RE =
  /\b(?:import|export)\b[^"'`;]*?\bfrom\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

/** Файл и всё, что он импортирует из своего приложения (вглубь), кроме skip. */
export function closure(
  app: ExpoApp,
  entries: readonly string[],
  skip: ReadonlySet<string> = new Set(),
): Set<string> {
  const seen = new Set<string>(skip);
  const queue = [...entries];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of readFileSync(file, "utf8").matchAll(IMPORT_RE)) {
      const target = resolveImport(app, file, (m[1] ?? m[2]) as string);
      if (target && !seen.has(target)) queue.push(target);
    }
  }
  for (const file of skip) seen.delete(file);
  return seen;
}

/** _layout-файлы над окном, до корня app/: их переходы (BuyerGate) — тоже переходы окна. */
export function layoutsAbove(app: ExpoApp, routeFile: string): string[] {
  const appDir = join(app.root, "app");
  const layouts: string[] = [];
  for (let dir = dirname(routeFile); dir.startsWith(appDir); dir = dirname(dir)) {
    for (const name of ["_layout.tsx", "_layout.web.tsx"]) {
      const path = join(dir, name);
      if (existsSync(path)) layouts.push(path);
    }
    if (dir === appDir) break;
  }
  return layouts;
}

/** Окна, на которые ссылается код: clientHref("contract", …), clientHref(x ? "a" : "b", …). */
export function hrefTargets(app: ExpoApp, files: Iterable<string>): Set<string> {
  const call = new RegExp(`\\b(?:${app.hrefFn})\\(([^,)]*)`, "g");
  const targets = new Set<string>();
  for (const file of files) {
    for (const m of readFileSync(file, "utf8").matchAll(call)) {
      for (const key of (m[1] as string).matchAll(/"([a-z-]+)"/g)) targets.add(key[1] as string);
    }
  }
  return targets;
}

/** Вызовы, первый аргумент которых — куда идти. */
const NAV_CALLS = new Set(["push", "replace", "navigate", "setParams", "dismissTo", "redirect"]);
/** Атрибуты и поля объекта с адресом: href="/…", to: "/…", { pathname: "/…" }. */
const NAV_KEYS = new Set(["href", "to", "pathname"]);

function keyName(name: ts.Node): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

/**
 * Адреса строкой в переходах: router.push("/…") (и на несколько строк, и в
 * тернарном операторе), dismissTo("/"), href="/…", <Link to="/…">,
 * navigate({ to: "/…" }), `/contract/${id}`, "/contract/" + id, константа
 * FORECAST_PATH = "/…". Разбор — по
 * дереву TypeScript, а не по строкам: перенос строки проверку не обходит.
 * У шаблона со вставкой — его начало до первой вставки.
 */
export function navigationLiterals(source: string): { path: string; line: number }[] {
  const file = ts.createSourceFile(
    "x.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = new Map<number, { path: string; line: number }>();
  const literal = (node: ts.Node): string | null => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) return node.head.text;
    return null;
  };
  // Строки внутри значения; вложенные вызовы (clientHref("x"), webPath("x")) — не адреса.
  const collect = (node: ts.Node): void => {
    const text = literal(node);
    if (text !== null) {
      if (text.startsWith("/") && !found.has(node.getStart())) {
        const line = file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        found.set(node.getStart(), { path: text, line });
      }
      if (!ts.isTemplateExpression(node)) return;
    }
    if (ts.isCallExpression(node)) return;
    ts.forEachChild(node, collect);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee)
          ? callee.name.text
          : null;
      if (name !== null && NAV_CALLS.has(name)) for (const arg of node.arguments) collect(arg);
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      if (NAV_KEYS.has(node.name.getText(file))) collect(node.initializer);
    } else if (ts.isPropertyAssignment(node)) {
      const key = keyName(node.name);
      if (key !== null && NAV_KEYS.has(key)) collect(node.initializer);
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      // Адрес в константе: const FORECAST_PATH = "/today/forecast".
      if (/path$/i.test(node.name.getText(file))) collect(node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return [...found.values()].sort((a, b) => a.line - b.line);
}

/** Исходники приложения в папках dirs, без тестов. */
export function sourceFiles(root: string, dirs: readonly string[]): string[] {
  return dirs
    .flatMap((dir) => walk(join(root, dir)))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
}

/** Переходы строкой мимо реестра во всех исходниках приложения: «файл:строка адрес». */
export function rawNavigation(root: string, dirs: readonly string[] = ["app", "src"]): string[] {
  return sourceFiles(root, dirs).flatMap((file) =>
    navigationLiterals(readFileSync(file, "utf8")).map(
      (hit) => `${relative(root, file)}:${hit.line} ${hit.path}`,
    ),
  );
}
