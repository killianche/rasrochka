// E1.5 в браузере: «Сегодня», приём (нажатия до «Принято»), сторно, «я
// оплатил», список договоров с фильтрами, касса — 390 и 1440 px, обе темы,
// крупный шрифт 200 % (прокрутка вбок). Вход — по демо-ссылке (D-077).
// Платёж принимает по-настоящему: запускать на стенде или демо после сброса.
//   node apps/web/scripts/shots-e1-5.mjs [адрес кабинета] [папка снимков]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const BASE = process.argv[2] ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const OUT = resolve(process.argv[3] ?? "docs/shots/phase-1/e1-5");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = {};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
page.on("pageerror", (e) => log("pageerror:", e.message));
page.on("console", (m) => m.type() === "error" && log("console.error:", m.text()));

async function size(width) {
  await page.setViewport(
    width === 390
      ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { width: 1440, height: 900, deviceScaleFactor: 1 },
  );
}
const theme = (scheme) =>
  page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
async function shot(name, full = true) {
  await page.evaluate(() => document.fonts.ready);
  await sleep(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  log("снимок", name);
}
const byText = (text, tag = "*") => `::-p-xpath(//${tag}[contains(normalize-space(.), "${text}")])`;
async function click(selector) {
  const el = await page.waitForSelector(selector, { visible: true, timeout: 20_000 });
  await el.click();
}
/**
 * Насколько содержимое шире экрана: по правому краю элементов, а не только по
 * прокрутке — обрезанное overflow-hidden содержимое прокрутки не даёт.
 */
const wide = () =>
  page.evaluate(() => {
    let right = 0;
    for (const el of document.querySelectorAll("main *")) {
      right = Math.max(right, el.getBoundingClientRect().right);
    }
    return Math.max(0, Math.round(right - innerWidth));
  });
const go = async (path) => {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle0" });
  await sleep(500);
};

try {
  await go("/demo/owner-electronics");
  await page.waitForSelector("main h2", { timeout: 30_000 });

  // «Сегодня» в обеих темах и размерах.
  for (const [width, scheme] of [
    [390, "light"],
    [390, "dark"],
    [1440, "light"],
    [1440, "dark"],
  ]) {
    await size(width);
    await theme(scheme);
    await go("/today");
    await page.waitForSelector("main h2", { timeout: 20_000 });
    await shot(`a-01-today-${width}-${scheme}`);
  }

  // Приём из «Сегодня»: нажатия до «Принято» (цель 08 §4.2 — не больше 3).
  await size(390);
  await theme("light");
  await go("/today");
  let clicks = 0;
  const started = Date.now();
  await click('main button[aria-label^="Принять"]');
  clicks++;
  await page.waitForSelector("dialog[open]");
  await shot("a-02-accept-390-light", false);
  await click("dialog[open] button[type=submit]");
  clicks++;
  await page.waitForSelector(byText("Чек отправлен клиенту"), { timeout: 20_000 });
  facts.clicksToAccepted = clicks;
  facts.msToAccepted = Date.now() - started;
  await shot("a-03-accepted-390-light", false);
  await click(byText("Готово", "button"));
  clicks++;
  facts.clicksWithDone = clicks;

  // Крупный шрифт 200 %: «Сегодня» и окно приёма без прокрутки вбок.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await sleep(600);
  facts.today200wide = await wide();
  await shot("a-04-today-390-font200");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });

  // «Я оплатил»: строка с «Подтвердить» и «Не нашёл» — на снимке «Сегодня» выше;
  // «Не нашёл» — окно с причиной.
  await go("/today");
  const reject = await page.$(byText("Не нашёл", "button"));
  if (reject) {
    await reject.click();
    await page.waitForSelector("dialog[open]");
    await shot("b-01-claim-reject-390-light", false);
    await page.keyboard.press("Escape");
  }

  // Сторно: договор Евлоевой (кассир принял часть) — владелец видит «Сторно».
  await go("/contracts?q=Евлоева&status=active");
  await click(`main ul li a[href^="/contracts/"]`);
  await page.waitForSelector(byText("Платежи", "h2"));
  await shot("c-01-card-payments-390-light");
  const reverse = await page.$(byText("Сторно", "button"));
  if (reverse) {
    await reverse.click();
    await page.waitForSelector("dialog[open]");
    await click('dialog[open] ::-p-aria([role="radio"][name="Другое"])');
    await click("dialog[open] button[type=submit]");
    await sleep(500);
    facts.reverseFocusOnError = await page.evaluate(() => document.activeElement?.tagName);
    await shot("c-02-reverse-error-390-light", false);
    await page.keyboard.press("Escape");
  }

  // Список договоров: фильтры в адресе.
  for (const [width, scheme] of [
    [390, "light"],
    [1440, "dark"],
  ]) {
    await size(width);
    await theme(scheme);
    await go("/contracts?overdue=1&status=active");
    // Фильтры заданы в адресе — на телефоне панель уже раскрыта.
    await shot(`d-01-contracts-filters-${width}-${scheme}`);
  }

  // Касса за день.
  for (const [width, scheme] of [
    [390, "dark"],
    [1440, "light"],
  ]) {
    await size(width);
    await theme(scheme);
    await go("/cash");
    await page.waitForSelector("main h2", { timeout: 20_000 });
    await shot(`e-01-cash-${width}-${scheme}`);
  }
  await size(390);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await sleep(500);
  facts.cash200wide = await wide();
  await shot("e-02-cash-390-font200");

  // Кассир: своя касса.
  const cashier = await browser.createBrowserContext();
  const cp = await cashier.newPage();
  await cp.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await cp.goto(`${BASE}/demo/cashier`, { waitUntil: "networkidle0" });
  await cp.waitForSelector("main h2", { timeout: 30_000 });
  await cp.goto(`${BASE}/cash`, { waitUntil: "networkidle0" });
  await sleep(1200);
  await cp.screenshot({ path: `${OUT}/e-03-cash-cashier-390.png`, fullPage: true });
  await cashier.close();
} catch (error) {
  await page.screenshot({ path: `${OUT}/zz-failure.png`, fullPage: true }).catch(() => undefined);
  log("сбой на", page.url());
  throw error;
} finally {
  writeFileSync(`${OUT}/facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
  log("факты", JSON.stringify(facts));
  await browser.close();
}
