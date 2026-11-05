// Вход по демо-ссылке на нужную страницу (цикл 10): `to` — только внутренний
// путь; чужой домен, схема, «//», «\», управляющие символы и петля на /demo —
// отвергаются (null — человек просто входит на главную).
import { describe, expect, it } from "vitest";
import { DEMO_TARGET_MAX, safeInternalPath } from "../src/demo/link";

describe("safeInternalPath", () => {
  it("внутренние пути проходят как есть", () => {
    for (const p of [
      "/contracts",
      "/contracts/0190a000-0000-7000-8000-0000000000d1/change/restructure",
      "/contracts/new?client=0190a000-0000-7000-8000-0000000000d1",
      "/clients?letter=V",
      "/contract/{contract:А-000008}",
    ]) {
      expect(safeInternalPath(p), p).not.toBeNull();
    }
    expect(safeInternalPath("/clients?letter=V")).toBe("/clients?letter=V");
  });

  it("переход на чужой сайт — нет", () => {
    for (const p of [
      "https://evil.example/x",
      "//evil.example/x",
      "/\\evil.example",
      "\\\\evil.example",
      "/%2F%2Fevil.example",
      "%2F%2Fevil.example",
      "/%5Cevil.example",
      "javascript:alert(1)",
      "/javascript:alert(1)",
      "data:text/html,<b>x</b>",
      "evil.example",
      "",
      " /contracts",
      "/contracts\n/evil",
      "/demo/owner-electronics",
      "/demo",
      `/${"a".repeat(DEMO_TARGET_MAX)}`,
      "/%E0%A4%A",
      "http:/evil.example",
      // Разбор адреса схлопывает «.» и «..» в «//evil.com» (ревью цикла 10).
      "/.//evil.com",
      "/%2e//evil.com",
      "/..//evil.com",
      "/a/..//evil.com",
      "/%2e%2e//evil.com",
    ]) {
      expect(safeInternalPath(p), JSON.stringify(p)).toBeNull();
    }
    expect(safeInternalPath(123)).toBeNull();
    expect(safeInternalPath(undefined)).toBeNull();
  });
});
