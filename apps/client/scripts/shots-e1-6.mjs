// E1.6 в браузере: приложение покупателя (веб-версия демо) и кабинет.
// Сквозной сценарий на 390 px: Котиев → «Рассрочки» → ближайший платёж →
// «Как оплатить» → «Скопировать» → «Я оплатил» → скриншот → «Отправить
// магазину» (нажатия считаются); владелец «Электроники» подтверждает в
// «Сегодня»; покупатель видит «Принято», остаток меньше. Снимки: обе темы,
// 390 и 1440 px, шрифт 200 %, просрочка, закрытая, новичок; каждая ссылка
// покупателя на 390 px. Замер «Рассрочек» на слабом телефоне — как в циклах
// 3–4: 390 px, CPU ×4, Slow 4G, без кэша, медиана из 3.
// Платёж сообщает и подтверждает по-настоящему: на стенде или демо после сброса.
//   node apps/client/scripts/shots-e1-6.mjs <адрес приложения> <адрес кабинета> [папка]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const sharp = createRequire(new URL("../../api/package.json", import.meta.url))("sharp");
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const APP = process.argv[2] ?? "https://rasrochka-klient.217-177-75-68.sslip.io";
const CABINET = process.argv[3] ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const OUT = resolve(process.argv[4] ?? "docs/shots/phase-1/e1-6");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = { taps: [], links: {} };

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function newPage(viewport = PHONE) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => log("pageerror:", e.message));
  page.on("console", (m) => m.type() === "error" && log("console.error:", m.text().slice(0, 200)));
  await page.setViewport(viewport);
  return page;
}

const theme = (page, scheme) =>
  page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
const byText = (text, tag = "*") => `::-p-xpath(//${tag}[contains(normalize-space(.), "${text}")])`;
const button = (name) =>
  `::-p-xpath(//*[@role="button" and contains(@aria-label, "${name}")] | //button[contains(normalize-space(.), "${name}")])`;

async function shot(page, name, { tall = false } = {}) {
  await page.evaluate(() => document.fonts.ready);
  await sleep(900);
  if (tall) {
    // ScrollView веб-версии прокручивается внутри экрана: снимок целиком — высоким окном.
    const vp = page.viewport();
    const height = await page.evaluate(() =>
      Math.max(...[...document.querySelectorAll("div")].map((d) => d.scrollHeight)),
    );
    await page.setViewport({ ...vp, height: Math.min(Math.max(height + 120, vp.height), 6000) });
    await sleep(500);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    await page.setViewport(vp);
  } else {
    await page.screenshot({ path: `${OUT}/${name}.png` });
  }
  log("снимок", name);
}

/** Нажатие покупателя: считается в сценарии. */
async function tap(page, selector, counter) {
  const el = await page.waitForSelector(selector, { visible: true, timeout: 20_000 });
  await el.click();
  if (counter) counter.push(selector);
}

/** Насколько содержимое шире экрана (обрезанное тоже). */
const wide = (page) =>
  page.evaluate(() => {
    let right = 0;
    // Только то, что начинается на экране: соседние вкладки лежат за краем нарочно.
    for (const el of document.querySelectorAll("#root *")) {
      const r = el.getBoundingClientRect();
      // Служебный замер ширины суммы (UI-кит, fit.tsx) скрыт и нарочно широкий.
      if (el.closest('[aria-hidden="true"]')) continue;
      if (r.width > 0 && r.height > 0 && r.left < innerWidth && r.right > right) right = r.right;
    }
    return Math.max(0, Math.round(right - innerWidth));
  });

async function demoLogin(page, who) {
  await page.goto(`${APP}/demo/${who}`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => location.pathname !== "/" || document.querySelector("#root *"), {
    timeout: 30_000,
  });
  await sleep(1500);
}

const remainingOnContract = (page) =>
  page.evaluate(
    () => /Осталось ([\d\s ]+₽)/.exec(document.body.textContent)?.[1]?.replace(/\s/g, " ") ?? null,
  );

/** ONLY=perf — только замер скорости (повторный прогон без сценария). */
const PERF_ONLY = process.env.ONLY === "perf";

try {
  if (!PERF_ONLY) await scenario();
  await perf();
} finally {
  writeFileSync(`${OUT}/facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
  log("факты", JSON.stringify(facts));
  await browser.close();
}

async function scenario() {
  // ------------------------------------------------ каждая ссылка покупателя на 390 px
  for (const who of ["buyer", "buyer-overdue", "buyer-two-stores", "buyer-closed", "buyer-new"]) {
    const page = await newPage();
    await theme(page, "light");
    const t0 = Date.now();
    await demoLogin(page, who);
    await page.waitForSelector('[data-testid="installments"]', { timeout: 30_000 });
    await sleep(800);
    const text = await page.evaluate(() => document.body.textContent);
    facts.links[who] = {
      ms: Date.now() - t0,
      path: await page.evaluate(() => location.pathname),
      wide: await wide(page),
      remaining: /Осталось/.test(text),
      overdue: /Просрочка/.test(text),
      empty: /Здесь появятся рассрочки/.test(text),
    };
    await shot(page, `a-${who}-390-light`, { tall: true });
    if (who === "buyer-overdue") {
      await theme(page, "dark");
      await shot(page, `a-${who}-390-dark`, { tall: true });
    }
    if (who === "buyer-closed") {
      await tap(page, button("Закрытые"));
      await shot(page, `a-${who}-390-light-open`, { tall: true });
    }
    await page.browserContext().close();
  }

  // ------------------------------------------------ сквозной сценарий: Котиев
  const buyer = await newPage();
  await theme(buyer, "light");
  await demoLogin(buyer, "buyer-two-stores");
  await buyer.waitForSelector('[data-testid="installments"]');
  const taps = [];
  const startedAt = Date.now();
  await tap(buyer, button("Ближайший платёж"), taps);
  await buyer.waitForSelector('[data-testid="pay"]');
  await sleep(600);
  await shot(buyer, "b-01-pay-390-light", { tall: true });
  await tap(buyer, button("Скопировать"), taps);
  await sleep(300);
  facts.copied = await buyer.evaluate(() => /Скопировано/.test(document.body.textContent));
  await tap(buyer, button("Я оплатил"), taps);
  await buyer.waitForSelector('[data-testid="claim"]');
  await sleep(600);
  const png = "/tmp/rasrochka-e1-6-transfer.png";
  await sharp({ create: { width: 360, height: 640, channels: 3, background: "#f4f4f4" } })
    .png()
    .toFile(png);
  const [chooser] = await Promise.all([
    buyer.waitForFileChooser(),
    tap(buyer, button("Приложить скриншот"), taps),
  ]);
  await chooser.accept([png]);
  await sleep(1200);
  await shot(buyer, "b-02-claim-390-light", { tall: true });
  await tap(buyer, button("Отправить магазину"), taps);
  await buyer.waitForSelector(byText("Отправлено"), { timeout: 20_000 });
  facts.msToSent = Date.now() - startedAt;
  facts.taps = taps.length;
  facts.tapsWithoutCopy = taps.length - 1;
  await shot(buyer, "b-03-sent-390-light");
  // Договор: «на проверке у магазина».
  await tap(buyer, button("Готово"));
  await buyer.waitForSelector('[data-testid="contract"]');
  await sleep(800);
  facts.remainingBefore = await remainingOnContract(buyer);
  await shot(buyer, "b-04-contract-pending-390-light", { tall: true });
  const contractUrl = await buyer.evaluate(() => location.pathname);

  // Магазин подтверждает в «Сегодня».
  const owner = await newPage();
  await owner.goto(`${CABINET}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await owner.waitForSelector(byText("Сообщили об оплате"), { timeout: 30_000 });
  await sleep(800);
  await owner.screenshot({ path: `${OUT}/c-01-cabinet-today-claim-390.png`, fullPage: true });
  // «Подтвердить» в строке Котиева: ближайший блок, где есть и имя, и кнопка.
  const clicked = await owner.evaluate(() => {
    for (const btn of document.querySelectorAll("button")) {
      if (!btn.textContent?.startsWith("Подтвердить")) continue;
      let el = btn.parentElement;
      while (el && !el.textContent?.includes(": оплата")) el = el.parentElement;
      if (el?.textContent?.includes("Ислам К.") && !el.textContent.includes("Адам Г.")) {
        btn.click();
        return true;
      }
    }
    return false;
  });
  if (!clicked) throw new Error("нет кнопки «Подтвердить» у Котиева");
  await owner.waitForFunction(() => !/Ислам К\.: оплата/.test(document.body.textContent), {
    timeout: 20_000,
  });
  await sleep(800);
  await owner.screenshot({ path: `${OUT}/c-02-cabinet-today-confirmed-390.png`, fullPage: true });
  await owner.browserContext().close();

  // Покупатель видит «Принято», остаток меньше.
  await buyer.goto(`${APP}${contractUrl}`, { waitUntil: "networkidle0" });
  await buyer.waitForSelector('[data-testid="contract"]');
  await buyer.waitForSelector(byText("Принято"), { timeout: 20_000 });
  facts.remainingAfter = await remainingOnContract(buyer);
  await shot(buyer, "b-05-contract-accepted-390-light", { tall: true });
  // Платежи, профиль, тёмная тема, шрифт 200 %.
  await buyer.goto(`${APP}/payments`, { waitUntil: "networkidle0" });
  await buyer.waitForSelector('[data-testid="payments"]');
  await shot(buyer, "d-01-payments-390-light", { tall: true });
  await theme(buyer, "dark");
  await shot(buyer, "d-02-payments-390-dark", { tall: true });
  await buyer.goto(`${APP}/profile`, { waitUntil: "networkidle0" });
  await buyer.waitForSelector('[data-testid="profile"]');
  await shot(buyer, "d-03-profile-390-dark");
  await buyer.goto(`${APP}/`, { waitUntil: "networkidle0" });
  await buyer.waitForSelector('[data-testid="installments"]');
  await shot(buyer, "a-home-390-dark", { tall: true });
  await theme(buyer, "light");
  // Крупный шрифт 200 %: режим крупного текста UI-кита (на телефоне его
  // включает системный Dynamic Type; в веб-версии — настройка largeText).
  await buyer.evaluate(() => localStorage.setItem("rasrochka.client.largeText", "1"));
  for (const [path, id, name] of [
    ["/", "installments", "a-home-200pct"],
    [contractUrl, "contract", "b-06-contract-200pct"],
    [`${contractUrl}/pay`, "pay", "b-07-pay-200pct"],
  ]) {
    await buyer.goto(`${APP}${path}`, { waitUntil: "networkidle0" });
    await buyer.waitForSelector(`[data-testid="${id}"]`);
    await sleep(800);
    facts[`wide200:${id}`] = await wide(buyer);
    await shot(buyer, name, { tall: true });
  }
  await buyer.evaluate(() => localStorage.removeItem("rasrochka.client.largeText"));
  // ПК: веб-версия на 1440 — главная.
  await buyer.goto(`${APP}/`, { waitUntil: "networkidle0" });
  await buyer.waitForSelector('[data-testid="installments"]');
  await buyer.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await sleep(600);
  await shot(buyer, "a-home-1440-light");
  await buyer.browserContext().close();
}

async function perf() {
  // ------------------------------------------------ замер «Рассрочек» на слабом телефоне
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const page = await newPage({ ...PHONE, deviceScaleFactor: 3 });
    await demoLogin(page, "buyer-two-stores");
    await page.waitForSelector('[data-testid="installments"]');
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");
    await cdp.send("Network.clearBrowserCache");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: 200_000,
      uploadThroughput: 93_750,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(`${APP}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const ready = await page
      .waitForFunction(
        () => (/Осталось/.test(document.body.textContent) ? performance.now() : false),
        { timeout: 90_000, polling: 50 },
      )
      .then((h) => h.jsonValue());
    runs.push(Math.round(ready));
    log("замер «Рассрочки»", i + 1, Math.round(ready), "мс");
    await page.browserContext().close();
  }
  facts.perfRuns = runs;
  facts.perfMedian = [...runs].sort((a, b) => a - b)[1];
}
