// Сайт (1.21): все страницы собираются; слова — из каталога, без запрещённых
// слов и угроз; правовые тексты — с версией, датой и «черновик»; на демо —
// noindex; страницы лёгкие: без внешних шрифтов и скриптов, скрипт — только на
// удалении и с formatRub ядра; цвета — только переменные токенов.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findForbiddenWords, THREAT_WORDS_RE } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSite, siteCss } from "../src/build";

const PAGES = ["/", "/how/", "/support/", "/terms/", "/privacy/", "/consent/", "/delete/"];
let out: string;
const page = (p: string) => readFileSync(join(out, p, "index.html"), "utf8");
/** Видимый текст: без тегов, стилей, скриптов и данных. */
const visible = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/g, " ");

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "site-"));
  buildSite(out, {
    demo: true,
    clientUrl: "https://klient.example",
    cabinetUrl: "https://kabinet.example",
  });
});

describe("сайт", () => {
  it("все страницы на месте, у каждой — свой заголовок и noindex на демо", () => {
    for (const p of PAGES) {
      const html = page(p);
      expect(html).toContain('<html lang="ru">');
      expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(html).toMatch(/<h1>[^<]+<\/h1>/);
    }
    expect(readFileSync(join(out, "robots.txt"), "utf8")).toContain("Disallow: /");
  });

  it("главная: два входа — «Покупателям» и «Магазинам» — с адресами приложения и кабинета", () => {
    const html = page("/");
    expect(html).toContain(t.site.home.buyers.title);
    expect(html).toContain('href="https://klient.example"');
    expect(html).toContain(t.site.home.stores.title);
    expect(html).toContain('href="https://kabinet.example"');
  });

  it("правовые тексты: версия, дата словами и «черновик, ждёт юриста»", () => {
    for (const [p, doc] of [
      ["/terms/", t.legal.terms],
      ["/privacy/", t.legal.privacy],
      ["/consent/", t.legal.consent],
    ] as const) {
      expect(page(p)).toContain(t.legal.versionLine(doc.version, formatDate(doc.date), doc.draft));
    }
  });

  it("нет запрещённых слов и угроз ни на одной странице", () => {
    for (const p of PAGES) {
      const text = visible(page(p));
      expect(findForbiddenWords(text), p).toEqual([]);
      expect(text.match(THREAT_WORDS_RE), p).toBeNull();
    }
  });

  it("иконка встроена: браузер не просит /favicon.ico (404 в консоли)", () => {
    for (const p of PAGES) expect(page(p), p).toContain('<link rel="icon" href="data:,">');
  });

  it("лёгкие: без внешних шрифтов, стилей и скриптов; скрипт — только на удалении, маленький", () => {
    for (const p of PAGES) {
      const html = page(p);
      expect(html).not.toMatch(
        /<link[^>]+stylesheet|fonts\.googleapis|@font-face|https?:\/\/[^"]+\.js/,
      );
      expect(Buffer.byteLength(html), p).toBeLessThan(40_000);
      const scripts = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]);
      expect(scripts).toEqual(p === "/delete/" ? ["/delete.js"] : []);
    }
    const js = readFileSync(join(out, "delete.js"), "utf8");
    expect(Buffer.byteLength(js)).toBeLessThan(10_000);
    // Слов в скрипте нет — они в странице из каталога (#texts).
    expect(js).not.toMatch(/[А-Яа-яЁё]/);
  });

  it("стили: цвета только переменными токенов, тёмная тема — из tokens.css", () => {
    const css = siteCss();
    const own = css.slice(css.indexOf("box-sizing"));
    expect(own).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
    expect(css).toContain("@media (prefers-color-scheme: dark)");
  });

  it("удаление: что стирается и что остаётся — из ACCOUNT_DELETION, долг — словами экрана", () => {
    const html = page("/delete/");
    expect(html).toContain(t.account.erased.hardshipMessages);
    expect(html).toContain(t.account.kept.contracts);
    const data = JSON.parse(
      /<script type="application\/json" id="texts">([^<]+)<\/script>/.exec(html)?.[1] ?? "{}",
    );
    expect(data.debtTitle).toBe(t.account.debtTitle);
  });
});
