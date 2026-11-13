// Правовые тексты с версиями (цикл 9): поменяли текст — поднимите версию.
// Отпечаток каждой версии — src/ru/legal.lock.json; новая версия — новая строка
// в нём (старые не трогаются: человек согласился именно на тот текст).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legal } from "./ru/legal";

const lock = JSON.parse(
  readFileSync(new URL("./ru/legal.lock.json", import.meta.url), "utf8"),
) as Record<string, Record<string, string>>;

/** Отпечаток содержимого документа: всё, кроме номера версии. */
export function legalHash(doc: (typeof legal)["terms"]): string {
  const body = JSON.stringify({
    date: doc.date,
    draft: doc.draft,
    title: doc.title,
    lead: doc.lead,
    sections: doc.sections,
  });
  return createHash("sha256").update(body).digest("hex");
}

describe("правовые тексты", () => {
  for (const name of [
    "terms",
    "privacy",
    "consent",
    "historyConsent",
    "guarantorConsent",
  ] as const) {
    it(`${name}: текст версии ${legal[name].version} совпадает с отпечатком — поменяли текст, поднимите версию`, () => {
      const doc = legal[name];
      expect(doc.version).toMatch(/^\d+\.\d+$/);
      expect(doc.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(lock[name]?.[doc.version], `нет версии ${doc.version} в legal.lock.json`).toBe(
        legalHash(doc),
      );
    });
  }
});
