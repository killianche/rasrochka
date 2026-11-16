// Защита от дрейфа: таблица 09 §2.2 и `colors` обязаны совпадать до символа.
// Поменяли цвет в документе и забыли код (или наоборот) — тест падает.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLOR_TOKENS, colors, webColors } from "./colors";

const DOC = fileURLToPath(new URL("../../../docs/09-design-system.md", import.meta.url));

/** `surface-pressed` → `surfacePressed`. */
function camel(kebab: string): string {
  return kebab.replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

/** Ячейка таблицы без жирного шрифта и обратных кавычек. */
function clean(cell: string): string {
  return cell.replaceAll("**", "").replaceAll("`", "").trim();
}

type Row = { nebo: string; tetrad: string; seyf: string; seyfDay: string };

/** Строки таблицы §2.2: имя токена, «Небо», «Тетрадь», «Сейф» (D-144), «Сейф · день» (D-147). */
function parseColorTable(markdown: string): Map<string, Row> {
  const start = markdown.indexOf("### 2.2.");
  const end = markdown.indexOf("### 2.3.", start);
  if (start === -1 || end === -1) throw new Error("в 09 нет раздела §2.2");
  const rows = new Map<string, Row>();
  for (const line of markdown.slice(start, end).split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1);
    const [name, nebo, tetrad, seyf, seyfDay] = cells.map(clean);
    if (!name || !nebo || !tetrad || !seyf || !seyfDay) continue;
    if (name === "Токен" || name.startsWith("---")) continue;
    rows.set(camel(name), { nebo, tetrad, seyf, seyfDay });
  }
  return rows;
}

describe("цвета совпадают с таблицей 09 §2.2", () => {
  const table = parseColorTable(readFileSync(DOC, "utf8"));

  it("в таблице все 60 токенов, и других нет", () => {
    expect([...table.keys()].sort()).toEqual([...COLOR_TOKENS].sort());
    expect(table.size).toBe(60);
  });

  it("значения «Неба», «Тетради» и «Сейфа» — ровно из таблицы", () => {
    for (const [token, value] of table) {
      const key = token as (typeof COLOR_TOKENS)[number];
      expect({ token, nebo: colors.nebo[key] }).toEqual({ token, nebo: value.nebo });
      expect({ token, tetrad: colors.tetrad[key] }).toEqual({ token, tetrad: value.tetrad });
      expect({ token, seyf: webColors.seyf[key] }).toEqual({ token, seyf: value.seyf });
      expect({ token, seyfDay: webColors.seyfDay[key] }).toEqual({ token, seyfDay: value.seyfDay });
    }
  });

  it("у всех тем один и тот же набор ключей", () => {
    for (const palette of Object.values(webColors)) {
      expect(Object.keys(palette).sort()).toEqual([...COLOR_TOKENS].sort());
    }
  });

  it("«Сейф» — только у веба: в темах приложений его нет (D-144)", () => {
    expect(Object.keys(colors).sort()).toEqual(["nebo", "tetrad"]);
    expect(webColors.nebo).toBe(colors.nebo);
  });
});
