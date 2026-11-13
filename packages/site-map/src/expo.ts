// Что на самом деле есть в приложении Expo Router: окна по файлам app/ и
// переходы по коду (clientHref / businessHref в файле окна, его _layout и во
// всём, что они импортируют из своего приложения). Это сверяется с реестром
// окон packages/rules/src/screens — карта не может разойтись с кодом.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export interface ExpoApp {
  /** Папка приложения: apps/client. */
  root: string;
  /** Имя функции ссылок: clientHref. */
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
function resolveImport(app: ExpoApp, from: string, spec: string): string | null {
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

/** Файл и всё, что он импортирует из своего приложения (вглубь). */
export function closure(app: ExpoApp, entries: readonly string[]): Set<string> {
  const seen = new Set<string>();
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
  const call = new RegExp(`\\b${app.hrefFn}\\(([^,)]*)`, "g");
  const targets = new Set<string>();
  for (const file of files) {
    for (const m of readFileSync(file, "utf8").matchAll(call)) {
      for (const key of (m[1] as string).matchAll(/"([a-z-]+)"/g)) targets.add(key[1] as string);
    }
  }
  return targets;
}

/** Переходы строкой мимо реестра: router.push("/…"), href="/…", `/contract/${id}`. */
export function rawNavigation(app: ExpoApp): string[] {
  const raw =
    /(?:\b(?:push|replace|navigate|setParams)\(\s*["'`]\/)|(?:\bhref=\{?\s*["'`]\/)|(?:\bpathname:\s*["'`]\/)/;
  const hits: string[] = [];
  for (const dir of ["app", "src"]) {
    for (const file of walk(join(app.root, dir))) {
      if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (raw.test(line)) hits.push(`${relative(app.root, file)}:${i + 1}`);
        });
    }
  }
  return hits;
}
