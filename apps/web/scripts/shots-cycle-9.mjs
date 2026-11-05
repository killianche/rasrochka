// Цикл 9 в браузере (демо), 390 px и 1440, светлая и тёмная.
//  * Сайт (1.21): главная, как это работает, правила, политика, согласие,
//    поддержка, удаление — 390 в обеих темах, главная — и на 1440.
//  * Главная покупателя с просрочкой (Х-8): «К оплате сейчас».
//  * Удаление (1.22): /demo/buyer-delete → Профиль → «Удалить аккаунт» → что
//    будет → «Получить код» → код → «Аккаунт удалён» → старый вход не открывает
//    рассрочки; «Электроника» → договор Дзейтова — та же сумма.
// Меняет данные демо (удаляет Дзейтова): запускать после reset.sh.
//   node apps/web/scripts/shots-cycle-9.mjs [кабинет] [приложение] [сайт] [папка]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const K = process.argv[2] ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const C = process.argv[3] ?? "https://rasrochka-klient.217-177-75-68.sslip.io";
const S = process.argv[4] ?? "https://rasrochka-sait.217-177-75-68.sslip.io";
const OUT = resolve(process.argv[5] ?? "docs/shots/phase-1/review-9");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = { errors: [], text: {}, checks: {} };
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});

async function tab(width, scheme = "light") {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e) => facts.errors.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => {
    if (m.type() === "error") facts.errors.push(`${p.url()}: ${m.text()}`);
  });
  await p.setViewport(
    width === 390
      ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { width: 1440, height: 900, deviceScaleFactor: 1 },
  );
  await p.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  return p;
}

async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready);
  await sleep(800);
  const vp = p.viewport();
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  if (vp && h > vp.height) await p.setViewport({ ...vp, height: Math.min(h + 40, 7000) });
  await sleep(300);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  if (vp) await p.setViewport(vp);
  facts.text[name] = (await p.evaluate(() => document.body.innerText)).slice(0, 3000);
  log("снимок", name);
}
const waitText = (p, t, timeout = 30_000) =>
  p.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, t);
const body = (p) => p.evaluate(() => document.body.innerText);
async function tap(p, sel) {
  const el = await p.waitForSelector(sel, { visible: true, timeout: 20_000 });
  await el.click();
}
const button = (n) => `::-p-aria([name="${n}"][role="button"])`;
// Сумма «59 236,76 ₽» после подписи — пробелы в ней неразрывные.
const money = (text, after) => {
  const i = text.indexOf(after);
  const m = text.slice(i).match(/[\d   ]+(,\d\d)?\s?₽/);
  return m ? m[0].replace(/[   ]/g, " ").trim() : null;
};

try {
  // 1. Сайт.
  const pages = [
    ["", "home"],
    ["how/", "how"],
    ["terms/", "terms"],
    ["privacy/", "privacy"],
    ["consent/", "consent"],
    ["support/", "support"],
    ["delete/", "delete"],
  ];
  for (const scheme of ["light", "dark"]) {
    const p = await tab(390, scheme);
    for (const [path, name] of pages) {
      await p.goto(`${S}/${path}`, { waitUntil: "networkidle0" });
      await shot(p, `review9-site-${name}-390-${scheme}`);
    }
  }
  const wide = await tab(1440);
  await wide.goto(`${S}/`, { waitUntil: "networkidle0" });
  await shot(wide, "review9-site-home-1440-light");

  // 2. Главная покупателя с просрочкой (Х-8).
  for (const scheme of ["light", "dark"]) {
    const p = await tab(390, scheme);
    await p.goto(`${C}/demo/buyer-overdue`, { waitUntil: "networkidle0" });
    await waitText(p, "К оплате сейчас");
    await shot(p, `review9-buyer-home-due-now-390-${scheme}`);
  }

  // 3. Удаление: тёмная — экран «что будет», светлая — весь путь.
  const dark = await tab(390, "dark");
  await dark.goto(`${C}/demo/buyer-delete`, { waitUntil: "networkidle0" });
  await waitText(dark, "Рассрочки");
  await dark.goto(`${C}/account/delete`, { waitUntil: "networkidle0" });
  await waitText(dark, "Долг не исчезнет");
  await shot(dark, "review9-delete-what-390-dark");

  const buyer = await tab(390);
  await buyer.goto(`${C}/demo/buyer-delete`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Осталось");
  const before = money(await body(buyer), "Осталось");
  facts.checks.buyerRemainingBefore = before;
  await shot(buyer, "review9-delete-0-home-390");
  await buyer.goto(`${C}/profile`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Удалить аккаунт");
  await shot(buyer, "review9-delete-1-profile-390");
  await tap(buyer, button("Удалить аккаунт"));
  await waitText(buyer, "Долг не исчезнет");
  await shot(buyer, "review9-delete-2-what-390");
  await tap(buyer, button("Получить код"));
  await waitText(buyer, "Код для разработки:");
  const code = (await body(buyer)).match(/Код для разработки:\s*(\d{6})/)?.[1];
  if (!code) throw new Error("кода на экране нет");
  await shot(buyer, "review9-delete-3-code-390");
  const input = await buyer.waitForSelector('input[inputmode="numeric"], input', { visible: true });
  await input.type(code);
  const buttons = await buyer.$$('[role="button"]');
  let pressed = false;
  for (const b of buttons.reverse()) {
    const name = await b.evaluate((e) => e.getAttribute("aria-label") ?? e.textContent);
    if (name?.trim() === "Удалить аккаунт") {
      await b.click();
      pressed = true;
      break;
    }
  }
  if (!pressed) throw new Error("кнопки «Удалить аккаунт» нет");
  await waitText(buyer, "Аккаунт удалён");
  await shot(buyer, "review9-delete-4-done-390");
  // Старый вход (сохранённая сессия) рассрочек больше не открывает.
  await buyer.goto(`${C}/`, { waitUntil: "networkidle0" });
  await sleep(1500);
  const after = await body(buyer);
  facts.checks.oldSessionShowsContracts = after.includes("Осталось");
  await shot(buyer, "review9-delete-5-old-session-390");

  // 4. Магазин: договор Дзейтова — та же сумма.
  const shop = await tab(390);
  await shop.goto(`${K}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await shop.goto(`${K}/contracts?q=${encodeURIComponent("Дзейтов")}`, {
    waitUntil: "networkidle0",
  });
  await waitText(shop, "Дзейтов");
  await shot(shop, "review9-delete-6-shop-list-390");
  facts.checks.shopListHasSameSum =
    before !== null && (await body(shop)).replace(/[  ]/g, " ").includes(before);
  await tap(shop, "::-p-text(Дзейтов)");
  await sleep(1500);
  await shot(shop, "review9-delete-7-shop-card-390");
  facts.checks.shopCardHasSameSum =
    before !== null && (await body(shop)).replace(/[  ]/g, " ").includes(before);
} catch (e) {
  facts.errors.push(`сбой сценария: ${e.message}`);
  console.error(e);
} finally {
  writeFileSync(`${OUT}/facts-cycle-9.json`, JSON.stringify(facts, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ checks: facts.checks, errors: facts.errors }, null, 2));
