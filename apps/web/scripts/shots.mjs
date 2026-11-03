// Снимки веба для docs/shots/phase-0 (1440×900, обе темы) и проверка входа
// руками в headless Chromium против запущенного API: телефон → код (devCode из
// ответа API в development) → выбор магазина → кабинет. Только синтетика.
//   node apps/web/scripts/shots.mjs [адрес веба] [папка снимков] [телефон]
// Нужны: vite preview (с прокси на API), API с OTP_PROVIDER=dev, в базе —
// синтетический магазин, где этот номер — сотрудник.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";

const BASE = process.argv[2] ?? "http://127.0.0.1:4180";
const OUT = resolve(process.argv[3] ?? "docs/shots/phase-0");
const PHONE = process.argv[4] ?? "9280000001";
const SHOP = process.env.SHOP_NAME ?? "Электроника Назрань";

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});

const log = (...args) => console.log("•", ...args);

/** Экран успокоился: шрифты загружены, появление (≤ 1,2 с, 09 §6) закончилось. */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 1300));
}

async function shot(page, name) {
  await settle(page);
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path });
  log("снимок", path);
}

async function setScheme(page, scheme) {
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
}

try {
  const page = await browser.newPage();
  page.on("console", (m) => m.type() === "error" && log("console.error:", m.text()));
  page.on("pageerror", (e) => log("pageerror:", e.message));

  // 1. Вход: светлая и тёмная.
  await setScheme(page, "light");
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#phone");
  await shot(page, "web-login-light");
  await setScheme(page, "dark");
  await shot(page, "web-login-dark");
  await setScheme(page, "light");

  // 2. Телефон → код. Код разработки API отдаёт в ответе (только development).
  await page.type("#phone", PHONE);
  const shown = await page.$eval("#phone", (el) => el.value);
  log("в поле:", shown);
  await page.click("button[type=submit]");
  const hint = await page.waitForSelector("xpath/.//p[contains(., 'Код для разработки')]", {
    timeout: 10_000,
  });
  const devCode = (await hint.evaluate((el) => el.textContent ?? "")).replace(/\D/g, "");
  log("код из ответа API:", devCode);
  await page.type("input[autocomplete=one-time-code]", devCode);

  // 3. Несколько магазинов — выбираем; один — веб выбирает сам.
  await page.waitForFunction(
    () =>
      /\/(today|admin)/.test(location.pathname) ||
      document.body.textContent.includes("Выберите магазин"),
    { timeout: 15_000 },
  );
  if (await page.evaluate(() => document.body.textContent.includes("Выберите магазин"))) {
    log("несколько магазинов — выбираем", SHOP);
    const [button] = await page.$$(`xpath/.//button[.//span[text()='${SHOP}']]`);
    await button.click();
  }
  await page.waitForFunction(() => location.pathname === "/today", { timeout: 15_000 });
  await page.waitForSelector("nav[aria-label='Разделы']");
  log("кабинет:", await page.evaluate(() => location.pathname));
  const menu = await page.$$eval("nav[aria-label='Разделы'] a", (links) =>
    links.map((a) => a.textContent),
  );
  log("меню:", menu.join(", "));
  await page.mouse.move(1400, 880);
  await shot(page, "web-cabinet-light");

  // 4. Тёмная после перезагрузки: access был только в памяти — вход восстанавливается
  //    по refresh из sessionStorage вместе с выбранным магазином.
  await setScheme(page, "dark");
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector("nav[aria-label='Разделы']");
  log("после перезагрузки:", await page.evaluate(() => location.pathname));
  await shot(page, "web-cabinet-dark");

  // Хранилище: refresh — в sessionStorage, access нигде не лежит.
  const stored = await page.evaluate(() => ({
    session: Object.keys(sessionStorage),
    local: Object.keys(localStorage),
  }));
  log(
    "sessionStorage:",
    stored.session.join(", "),
    "| localStorage:",
    stored.local.join(", ") || "—",
  );
} finally {
  await browser.close();
}
