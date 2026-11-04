// Цикл 6 в браузере (демо): E1.6г — владелец оформляет договор «подтвердить в
// приложении» → покупатель по ссылке подтверждает → кабинет видит и берёт
// взнос; «Это не я» → «Клиент не подтвердил» в «Сегодня». E1.8 — владелец в
// «Сотрудниках», приглашённая по ссылке принимает, работает кассиром, владелец
// отключает — следующий экран у неё отказ без перезагрузки. 390 и 1440 px.
// Меняет данные демо: запускать после сброса (reset.sh).
//   node apps/web/scripts/shots-cycle-6.mjs [кабинет] [приложение] [папка]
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
const OUT = resolve(process.argv[4] ?? "docs/shots/phase-1/cycle-6");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = {};
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});

async function tab(width, scheme) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e) => log("pageerror:", e.message));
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
  await sleep(900);
  const vp = p.viewport();
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  if (vp && h > vp.height) await p.setViewport({ ...vp, height: Math.min(h + 40, 6000) });
  await sleep(400);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  if (vp) await p.setViewport(vp);
  log("снимок", name);
}
const text = (p) => p.evaluate(() => document.body.innerText);
const waitText = (p, t, timeout = 30_000) =>
  p.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, t);
async function tapText(p, t) {
  const el = await p.waitForSelector(`::-p-text(${t})`, { visible: true, timeout: 20_000 });
  await el.click();
}
const button = (n) => `::-p-aria([name="${n}"][role="button"])`;
async function tap(p, sel) {
  const el = await p.waitForSelector(sel, { visible: true, timeout: 20_000 });
  await el.click();
}

try {
  // ---------------------------------------------------------------- E1.6г
  const owner = await tab(390, "light");
  await owner.goto(`${K}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await owner.waitForSelector("main h1", { timeout: 30_000 });
  await owner.goto(`${K}/clients`, { waitUntil: "networkidle0" });
  await tap(owner, "xpath/.//a[.//span[contains(., 'Ахильгова')]]");
  await tap(owner, `::-p-aria([name="Новый договор"][role="link"])`);
  await owner.waitForSelector("input[type=search]");
  await owner.type("input[type=search]", "Samsung");
  await sleep(1200);
  await tap(owner, "xpath/.//ul//button[.//span[contains(., 'Samsung')]]");
  for (const wait of ["Первый платёж", "Без поручителя", "Клиент видел товар"]) {
    await tap(owner, button("Дальше"));
    await waitText(owner, wait);
  }
  await tap(owner, "xpath/.//label[.//span[contains(., 'Клиент видел товар')]]");
  await sleep(500);
  await tap(owner, "xpath/.//label[.//span[contains(., 'Клиент подтвердит в приложении')]]");
  await shot(owner, "a-01-review-app-390-light");
  await tap(owner, button("Зафиксировать условия"));
  await waitText(owner, "Ждём подтверждения в приложении");
  await shot(owner, "a-02-waiting-390-light");
  const contractId = new URL(owner.url()).searchParams.get("draft");
  facts.contractId = contractId;

  const buyer = await tab(390, "light");
  await buyer.goto(`${C}/demo/buyer-confirm`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Ждёт вашего подтверждения");
  await shot(buyer, "a-03-buyer-home-390-light");
  await buyer.goto(`${C}/contract/${contractId}/confirm`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Подтверждаю");
  facts.disclosure = (await text(buyer)).replace(/\s+/g, " ").slice(0, 900);
  await shot(buyer, "a-04-buyer-confirm-390-light");
  const started = Date.now();
  await tapText(buyer, "Подтверждаю");
  await waitText(buyer, "Договор подтверждён");
  await shot(buyer, "a-05-buyer-confirmed-390-light");
  await waitText(owner, "Чем он заплатил", 30_000);
  facts.kabinetSawConfirmMs = Date.now() - started;
  await shot(owner, "a-06-owner-down-390-light");
  await tap(owner, button("Наличными"));
  await waitText(owner, "Договор оформлен");
  await owner.goto(`${K}/contracts/${contractId}`, { waitUntil: "networkidle0" });
  await waitText(owner, "Подтверждён в приложении");
  await shot(owner, "a-07-owner-card-390-light");

  // «Это не я» — на договоре сида, который тоже ждёт её подтверждения.
  await buyer.goto(`${C}/`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Посмотреть и подтвердить");
  await tapText(buyer, "Посмотреть и подтвердить");
  await waitText(buyer, "Это не я");
  await tapText(buyer, "Это не я");
  await waitText(buyer, "Что не так?");
  await shot(buyer, "a-08-buyer-dispute-390-dark");
  await tapText(buyer, "Отправить магазину");
  await waitText(buyer, "Вы сообщили: это не я");
  await shot(buyer, "a-09-buyer-disputed-390-light");
  await owner.goto(`${K}/today`, { waitUntil: "networkidle0" });
  await waitText(owner, "Клиент не подтвердил");
  await shot(owner, "a-10-owner-today-dispute-390-light");
  const wide = await tab(1440, "dark");
  await wide.goto(`${K}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await wide.waitForSelector("main h1", { timeout: 30_000 });
  await waitText(wide, "Клиент не подтвердил");
  await shot(wide, "a-11-owner-today-dispute-1440-dark");

  // ---------------------------------------------------------------- E1.8
  await owner.goto(`${K}/staff`, { waitUntil: "networkidle0" });
  await waitText(owner, "Ждут ответа");
  await shot(owner, "b-01-staff-390-light");
  await wide.goto(`${K}/staff`, { waitUntil: "networkidle0" });
  await waitText(wide, "Ждут ответа");
  await shot(wide, "b-02-staff-1440-dark");

  const invited = await tab(390, "light");
  await invited.goto(`${K}/demo/invited`, { waitUntil: "networkidle0" });
  await waitText(invited, "Вас пригласили");
  await shot(invited, "b-03-invited-390-light");
  await tap(invited, button("Принять"));
  await waitText(invited, "Сегодня");
  await shot(invited, "b-04-invited-cashier-today-390-light");
  facts.cashierMenu = await invited.evaluate(() =>
    [...document.querySelectorAll("nav a")].map((a) => a.textContent?.trim()).filter(Boolean),
  );

  await owner.goto(`${K}/staff`, { waitUntil: "networkidle0" });
  await waitText(owner, "Амина Гагиева");
  await shot(owner, "b-05-staff-member-390-light");
  await tap(
    owner,
    "xpath/.//li[contains(., 'Амина Гагиева')]//button[normalize-space(.)='Отключить доступ']",
  );
  await waitText(owner, "Отключить доступ: Амина Гагиева?");
  await shot(owner, "b-06-disable-dialog-390-light");
  await tap(owner, "xpath/.//dialog//button[normalize-space(.)='Отключить']");
  await waitText(owner, "Доступ отключён");
  await shot(owner, "b-07-staff-disabled-390-light");

  // Без перезагрузки: следующий переход у кассира — отказ.
  await invited.evaluate(() => {
    const a = [...document.querySelectorAll("a")].find((x) => x.textContent?.includes("Договоры"));
    a?.click();
  });
  await sleep(4000);
  facts.afterDisable = (await text(invited)).replace(/\s+/g, " ").slice(0, 400);
  await shot(invited, "b-08-invited-after-disable-390-light");
} catch (error) {
  log("сбой:", error.message);
  throw error;
} finally {
  writeFileSync(`${OUT}/facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
  log("факты", JSON.stringify(facts));
  await browser.close();
}
