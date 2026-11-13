// Свайп заявок (D-109) на демо: 390 px, тема «Небо». Тянем карточку мышью влево —
// во вкладке «Рассрочки · Заявки» («В архив») и в архиве («Вернуть», «Удалить»).
//   node docs/shots/2026-11-13-swipe/shots.mjs
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core");
const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const OUT = import.meta.dirname;
const APP = "https://rasrochka-klient.217-177-75-68.sslip.io";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(`${APP}/demo/buyer`, { waitUntil: "networkidle2", timeout: 60_000 });
await sleep(2500);

/** Протянуть первую карточку (ссылку на товар) влево на 200 px. */
async function swipeFirst() {
  const link = await page.waitForSelector('[role="link"]', { timeout: 15_000 });
  const box = await link.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 10, y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(box.x + box.width - 10 - i * 10, y);
    await sleep(16);
  }
  await page.mouse.up();
  await sleep(800);
}
async function shot(name) {
  await sleep(500);
  await page.screenshot({ path: resolve(OUT, `${name}.png`) });
  console.log("•", name);
}
async function testIds() {
  return page.$$eval("[data-testid^='swipe-']", (els) => els.map((e) => e.getAttribute("data-testid")));
}

await page.goto(`${APP}/installments?part=requests`, { waitUntil: "networkidle2", timeout: 60_000 });
await sleep(2000);
await swipeFirst();
console.log("кнопки:", await testIds());
await shot("requests-swiped");
// Тап по открытой карточке закрывает её и не открывает товар.
await (await page.$('[role="link"]')).click();
await sleep(800);
console.log("после тапа:", new URL(page.url()).pathname, await testIds());

await page.goto(`${APP}/requests`, { waitUntil: "networkidle2", timeout: 60_000 });
await sleep(2000);
await swipeFirst();
console.log("адрес после свайпа:", new URL(page.url()).pathname);
await shot("archive-swiped");
// «В архив» в списке заявок: тост «Заявка в архиве · Вернуть».
await page.goto(`${APP}/installments?part=requests`, { waitUntil: "networkidle2", timeout: 60_000 });
await sleep(2000);
await swipeFirst();
await (await page.waitForSelector("[data-testid^='swipe-']")).click();
await sleep(1500);
await shot("requests-archived-toast");
await browser.close();
