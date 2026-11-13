// Модули каталога не импортируют друг друга по кругу: Metro в режиме
// разработки предупреждает «Require cycle», а порядок загрузки по кругу может
// отдать undefined вместо текста (screens.ts ↔ index.ts, ревью 076926d).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

/** Свои импорты файла (./x, ../x) → пути файлов. */
function localImports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/\bfrom\s*["'](\.{1,2}\/[^"']+)["']/g)].map((m) => {
    const base = resolve(dirname(file), m[1] as string);
    return statSync(`${base}.ts`, { throwIfNoEntry: false })
      ? `${base}.ts`
      : join(base, "index.ts");
  });
}

describe("каталог текстов: импорты без круга", () => {
  it("ни один модуль не приходит сам к себе по импортам", () => {
    const graph = new Map(sources(SRC).map((f) => [f, localImports(f)]));
    const cycles: string[] = [];
    const state = new Map<string, "open" | "done">();
    const visit = (file: string, path: string[]): void => {
      if (state.get(file) === "done") return;
      if (state.get(file) === "open") {
        cycles.push(
          [...path.slice(path.indexOf(file)), file].map((f) => f.slice(SRC.length)).join(" → "),
        );
        return;
      }
      state.set(file, "open");
      for (const next of graph.get(file) ?? []) visit(next, [...path, file]);
      state.set(file, "done");
    };
    for (const file of graph.keys()) visit(file, []);
    expect(cycles).toEqual([]);
  });
});
