// Картинки: список и папка совпадают, каждая лёгкая, всего не больше десяти,
// лицензия лежит рядом (цикл 12).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ILLUSTRATION_NAMES, ILLUSTRATIONS } from "./index";

const FILES = path.join(import.meta.dirname, "..", "files");

describe("объёмные картинки", () => {
  const webp = fs.readdirSync(FILES).filter((f) => f.endsWith(".webp"));

  it("в папке — ровно картинки из списка", () => {
    expect(webp.map((f) => f.replace(/\.webp$/, "")).sort()).toEqual(
      [...ILLUSTRATION_NAMES].sort(),
    );
    expect(Object.keys(ILLUSTRATIONS).sort()).toEqual([...ILLUSTRATION_NAMES].sort());
  });

  it("не больше 10 штук, каждая ≤ 30 КБ", () => {
    expect(webp.length).toBeLessThanOrEqual(10);
    for (const f of webp)
      expect(fs.statSync(path.join(FILES, f)).size).toBeLessThanOrEqual(30 * 1024);
  });

  it("у каждой записано, где она используется", () => {
    for (const name of ILLUSTRATION_NAMES)
      expect(ILLUSTRATIONS[name].usedIn.length).toBeGreaterThan(0);
  });

  it("лицензия MIT и источник лежат рядом", () => {
    expect(fs.readFileSync(path.join(FILES, "LICENSE"), "utf8")).toMatch(/MIT License/);
    expect(fs.readFileSync(path.join(FILES, "SOURCES.md"), "utf8")).toMatch(/fluentui-emoji/);
  });
});
