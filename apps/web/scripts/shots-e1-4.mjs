// E1.4 в браузере на демо: два сценария оформления договора со снимками на
// 390 и 1440 px в обеих темах и подсчётом нажатий продавца.
//   node apps/web/scripts/shots-e1-4.mjs [адрес кабинета] [папка снимков]
// А: калькулятор → «Оформить договор» → … → «Договор оформлен» → PDF.
// Б: карточка клиента → «Новый договор» → … → подпись на бумаге → готово.
// Плюс: список договоров, карточка договора, плашка «просрочка». Только синтетика.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const BASE = process.argv[2] ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const OUT = resolve(process.argv[3] ?? "docs/shots/phase-1/e1-4");
const PHONE = "9000000001";
const PHOTO = resolve("deploy/demo/photos/aircon.jpg");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let clicks = 0;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
// Отладка: кто обновляет сессию (вкладка и адрес).
browser.on("targetcreated", async (t) => {
  const pg = await t.page().catch(() => null);
  pg?.on(
    "request",
    (r) => r.url().endsWith("/auth/refresh") && log("REFRESH из новой вкладки", pg.url()),
  );
});
page.on(
  "request",
  (r) => r.url().endsWith("/auth/refresh") && log("REFRESH из основной", page.url()),
);
await page.setExtraHTTPHeaders({ "Accept-Language": "ru" });
page.on("pageerror", (e) => log("pageerror:", e.message));
page.on("console", (m) => m.type() === "error" && log("console.error:", m.text()));

async function settle() {
  await page.evaluate(() => document.fonts.ready);
  await sleep(1300);
}
async function shot(name) {
  await settle();
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  log("снимок", name);
}
async function size(width) {
  await page.setViewport(
    width === 390
      ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { width: 1440, height: 900, deviceScaleFactor: 1 },
  );
}
async function theme(scheme) {
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
}
/** Нажатие по роли и имени (aria) — считается как нажатие продавца. */
async function tap(selector, count = true) {
  const el = await page.waitForSelector(selector, { visible: true, timeout: 15_000 });
  await el.click();
  if (count) clicks++;
}
const button = (name) => `::-p-aria([name="${name}"][role="button"])`;
const link = (name) => `::-p-aria([name="${name}"][role="link"])`;
/** Ввод в поиск и пауза: список обновляется после задержки поиска. */
async function search(selector, text) {
  await page.type(selector, text);
  await sleep(900);
}
async function waitText(text) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 20_000 }, text);
}

try {
  // Вход владельца «Электроники Назрань» (код разработки — в ответе API демо).
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type("#phone", PHONE);
  await page.click("button[type=submit]");
  const hint = await page.waitForSelector("xpath/.//p[contains(., 'Код для разработки')]", {
    timeout: 15_000,
  });
  const code = (await hint.evaluate((el) => el.textContent ?? "")).replace(/\D/g, "");
  await page.type("input[autocomplete=one-time-code]", code);
  await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 15_000 });
  log("вход:", await page.evaluate(() => location.pathname));

  // ---------------------------------------------------------- А: из калькулятора
  for (const [width, scheme] of process.env.SKIP_A
    ? []
    : [
        [1440, "light"],
        [390, "dark"],
      ]) {
    await size(width);
    await theme(scheme);
    const tag = `${width}-${scheme}`;
    clicks = 0;
    await page.goto(`${BASE}/calculator`, { waitUntil: "networkidle0" });
    await page.type(
      "::-p-aria([name='Найти товар'][role='searchbox']), input[type=search]",
      "Samsung Galaxy A55",
    );
    await tap("xpath/.//ul//button[.//span[contains(., 'Samsung Galaxy A55')]]");
    await waitText("Оформить договор");
    await shot(`a-01-calculator-${tag}`);
    await tap(link("Оформить договор"));
    await page.waitForSelector("input[type=search]");
    await search("input[type=search]", "Котиев");
    await tap("xpath/.//button[.//span[contains(., 'Котиев Ислам')]]");
    await page.waitForSelector(button("Другой клиент"), { visible: true });
    await shot(`a-02-client-${tag}`);
    await tap(button("Дальше"));
    await waitText("Первый платёж");
    await shot(`a-03-terms-${tag}`);
    const summary = await page.evaluate(
      () =>
        document.querySelector("aside[aria-label='График платежей']")?.innerText ??
        document.querySelector(".sticky")?.innerText ??
        "",
    );
    log(`итог на экране (${tag}):`, summary.replace(/\s+/g, " ").slice(0, 220));
    await tap(button("Дальше"));
    await waitText("Без поручителя");
    await tap(button("Дальше"));
    await waitText("Клиент видел товар");
    // Перезагрузка: черновик на сервере, шаг тот же.
    await page.reload({ waitUntil: "networkidle0" });
    await waitText("Клиент видел товар");
    log("после перезагрузки:", await page.evaluate(() => location.search.slice(0, 60)));
    await shot(`a-04-review-${tag}`);
    await tap("xpath/.//label[.//span[contains(., 'Клиент видел товар')]]");
    await sleep(600);
    await tap(button("Зафиксировать условия"));
    const demo = await page.waitForSelector("xpath/.//*[contains(text(), 'Демо: код')]", {
      timeout: 20_000,
    });
    const otp = (await demo.evaluate((el) => el.textContent ?? "")).replace(/\D/g, "");
    await shot(`a-05-confirm-${tag}`);
    await page.type("input[autocomplete=one-time-code]", otp);
    await tap(button("Подтвердить"));
    await waitText("Чем он заплатил");
    await shot(`a-06-down-${tag}`);
    await tap(button("Наличными"));
    await waitText("Договор оформлен");
    await shot(`a-07-done-${tag}`);
    log(`нажатий продавца (сценарий А, ${tag}):`, clicks, "+ ввод: товар, фамилия клиента, код");
    // PDF: новая вкладка по ссылке на 5 минут.
    const tabPromise = browser.waitForTarget((t) => t.url().includes("/v1/contract-documents/"), {
      timeout: 20_000,
    });
    await tap(button("Распечатать договор"), false);
    const tab = await tabPromise;
    const res = await fetch(tab.url());
    const bytes = Buffer.from(await res.arrayBuffer());
    log(
      "PDF:",
      res.status,
      res.headers.get("content-type"),
      res.headers.get("cache-control"),
      bytes.subarray(0, 5).toString(),
      `${bytes.length} байт`,
    );
    (await tab.page())?.close();
    // Карточка договора.
    await tap(link("Открыть договор"), false);
    await waitText("Журнал");
    await shot(`a-08-card-${tag}`);
  }

  // ---------------------------------------------------------- Б: карточка клиента → бумага
  for (const [width, scheme] of process.env.SKIP_B
    ? []
    : [
        [390, "light"],
        [1440, "dark"],
      ]) {
    await size(width);
    await theme(scheme);
    const tag = `${width}-${scheme}`;
    clicks = 0;
    await page.goto(`${BASE}/clients`, { waitUntil: "networkidle0" });
    await tap("xpath/.//a[.//span[contains(., 'Евлоева Зарема')]]");
    await tap(link("Новый договор"));
    await page.waitForSelector("input[type=search]");
    await search("input[type=search]", "Холодильник LG");
    await tap("xpath/.//ul//button[.//span[contains(., 'Холодильник LG')]]");
    await shot(`b-01-goods-${tag}`);
    await tap(button("Дальше"));
    await waitText("Первый платёж");
    await tap(button("Дальше"));
    await waitText("Без поручителя");
    await tap(button("Дальше"));
    await waitText("Клиент видел товар");
    await tap("xpath/.//label[.//span[contains(., 'Клиент видел товар')]]");
    await sleep(600);
    await tap("xpath/.//label[.//span[contains(., 'Подпись на бумаге')]]");
    await tap(button("Зафиксировать условия"));
    await waitText("Сфотографировать подпись");
    await shot(`b-02-paper-${tag}`);
    const input = await page.$("input[type=file]");
    await input.uploadFile(PHOTO);
    clicks++;
    await waitText("Чем он заплатил");
    await tap(button("Переводом"));
    await waitText("Договор оформлен");
    await shot(`b-03-done-${tag}`);
    log(`нажатий продавца (сценарий Б, ${tag}):`, clicks, "+ ввод: товар");
  }

  // ---------------------------------------------------------- список, просрочка, золото
  for (const [width, scheme] of process.env.SKIP_C
    ? []
    : [
        [1440, "light"],
        [390, "dark"],
      ]) {
    await size(width);
    await theme(scheme);
    const tag = `${width}-${scheme}`;
    await page.goto(`${BASE}/contracts`, { waitUntil: "networkidle0" });
    await waitText("А-0000");
    await shot(`c-01-list-${tag}`);
    await page.goto(`${BASE}/contracts/new`, { waitUntil: "networkidle0" });
    await page.waitForSelector("input[type=search]");
    await search("input[type=search]", "Цечоев");
    await tap("xpath/.//button[.//span[contains(., 'Цечоев Беслан')]]", false);
    await waitText("просрочка");
    await shot(`c-02-overdue-${tag}`);
  }
  // Золото в рассрочку не оформить (ввод названия вручную).
  await size(1440);
  await theme("light");
  await page.goto(`${BASE}/contracts/new?client=${process.env.GOLD_CLIENT}&step=goods`, {
    waitUntil: "networkidle0",
  });
  await tap(button("Товар не из каталога"), false);
  await page.type('::-p-aria([name="Название"][role="textbox"])', "Золотые серьги 585");
  await waitText("Золото, серебро");
  await shot("c-03-gold-1440-light");
  // Шрифт 200 %: шаг «Условия» на телефоне.
  await size(390);
  await page.goto(`${BASE}/contracts`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await shot("c-04-list-390-font200");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  log("горизонтальная прокрутка на 200 % (список договоров):", overflow, "px");
} catch (error) {
  await page.screenshot({ path: `${OUT}/zz-failure.png`, fullPage: true }).catch(() => undefined);
  log("сбой на", page.url(), "— снимок zz-failure.png");
  log(
    (
      await page.evaluate(() => document.querySelector("main")?.innerText ?? "").catch(() => "")
    ).slice(0, 600),
  );
  throw error;
} finally {
  await browser.close();
}
