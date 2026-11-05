// Цикл 8, угол 2 — «первый звонок в поддержку» (демо /demo/admin), 1440 и 390.
// Три звонка пилота: 1) магазин «не могу войти, сотрудник не видит договоры»;
// 2) покупатель «мне пришёл договор, это не я» — найти человека по номеру;
// 3) покупатель «не пришло SMS с кодом». Снимки каждого шага и текст экранов в
// facts-admin.json; нажатия считаются по шагам сценария. Данные не меняет.
//   node apps/web/scripts/shots-cycle-8-admin.mjs [кабинет] [папка]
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
const OUT = resolve(process.argv[3] ?? "docs/shots/phase-1/review-8");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = { errors: [], text: {}, taps: {} };
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});

async function tab(width) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e) => facts.errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") facts.errors.push(m.text());
  });
  await p.setViewport(
    width === 390
      ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { width: 1440, height: 900 },
  );
  return p;
}
async function shot(p, name) {
  await sleep(900);
  const vp = p.viewport();
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  if (vp && h > vp.height) await p.setViewport({ ...vp, height: Math.min(h + 40, 6000) });
  await sleep(300);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  if (vp) await p.setViewport(vp);
  facts.text[name] = (await p.evaluate(() => document.body.innerText)).slice(0, 2500);
  console.log("•", name);
}
const click = async (p, xpath) => {
  const el = await p.waitForSelector(`xpath/${xpath}`, { visible: true, timeout: 20_000 });
  await el.click();
  await sleep(1200);
};

try {
  for (const w of [1440, 390]) {
    const p = await tab(w);
    await p.goto(`${K}/demo/admin`, { waitUntil: "networkidle0" });
    await sleep(1500);
    await shot(p, `review8-50-admin-overview-${w}`);
    // Звонок 1: магазин — карточка магазина, сотрудники, журнал.
    let taps = 0;
    await click(p, ".//a[contains(., 'Магазины')]");
    taps += 1;
    await shot(p, `review8-51-admin-orgs-${w}`);
    // По умолчанию — только заявки на проверку: работающий магазин — во «Все».
    await click(p, ".//main//*[self::button or self::label or self::a][normalize-space(.)='Все']");
    taps += 1;
    await click(p, ".//main//a[contains(., 'Электроника Назрань')]");
    taps += 1;
    await shot(p, `review8-52-admin-org-${w}`);
    facts.taps[`call1-${w}`] = taps;
    // Звонок 2 и 3: человек по номеру, коды SMS — раздел «Люди».
    await p.goto(`${K}/admin/people`, { waitUntil: "networkidle0" });
    await sleep(1000);
    await shot(p, `review8-53-admin-people-${w}`);
    await p.goto(`${K}/admin/notifications`, { waitUntil: "networkidle0" });
    await sleep(1000);
    await shot(p, `review8-54-admin-notifications-${w}`);
    await p.goto(`${K}/admin/audit`, { waitUntil: "networkidle0" });
    await sleep(1000);
    await shot(p, `review8-55-admin-audit-${w}`);
    await p.browserContext().close();
  }
} catch (e) {
  facts.errors.push(`СБОЙ: ${e.message}`);
  console.error(e);
} finally {
  writeFileSync(`${OUT}/facts-admin.json`, JSON.stringify(facts, null, 1));
  await browser.close();
}
