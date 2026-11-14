// Защита от дрейфа: таблица 09 §2.2 и `colors` обязаны совпадать до символа.
// Поменяли цвет в документе и забыли код (или наоборот) — тест падает.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLOR_TOKENS, colors } from "./colors";

const DOC = fileURLToPath(new URL("../../../docs/09-design-system.md", import.meta.url));

/** `surface-pressed` → `surfacePressed`. */
function camel(kebab: string): string {
  return kebab.replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

/** Ячейка таблицы без жирного шрифта и обратных кавычек. */
function clean(cell: string): string {
  return cell.replaceAll("**", "").replaceAll("`", "").trim();
}

/** Строки таблицы §2.2: имя токена, светлая, тёмная. */
function parseColorTable(markdown: string): Map<string, { light: string; dark: string }> {
  const start = markdown.indexOf("### 2.2.");
  const end = markdown.indexOf("### 2.3.", start);
  if (start === -1 || end === -1) throw new Error("в 09 нет раздела §2.2");
  const rows = new Map<string, { light: string; dark: string }>();
  for (const line of markdown.slice(start, end).split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1);
    const [name, light, dark] = cells.map(clean);
    if (!name || !light || !dark || name === "Токен" || name.startsWith("---")) continue;
    rows.set(camel(name), { light, dark });
  }
  return rows;
}

describe("цвета совпадают с таблицей 09 §2.2", () => {
  const table = parseColorTable(readFileSync(DOC, "utf8"));

  it("в таблице все 47 токенов, и других нет", () => {
    expect([...table.keys()].sort()).toEqual([...COLOR_TOKENS].sort());
    expect(table.size).toBe(47);
  });

  it("значения светлой и тёмной темы — ровно из таблицы", () => {
    for (const [token, value] of table) {
      const key = token as (typeof COLOR_TOKENS)[number];
      expect({ token, light: colors.light[key] }).toEqual({ token, light: value.light });
      expect({ token, dark: colors.dark[key] }).toEqual({ token, dark: value.dark });
    }
  });

  it("у обеих тем один и тот же набор ключей", () => {
    expect(Object.keys(colors.light).sort()).toEqual([...COLOR_TOKENS].sort());
    expect(Object.keys(colors.dark).sort()).toEqual([...COLOR_TOKENS].sort());
  });
});
