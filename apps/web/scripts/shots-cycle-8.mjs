// Цикл 8 в браузере (демо), 390 px и 1440. E1.10: покупатель с просрочкой
// (/demo/buyer-overdue) → iPhone 13 → «Мне сейчас трудно платить» → «Отправить
// магазину» → «Магазин рассматривает»; «Электроника» → «Сегодня» → «Просят
// отсрочку» → «Дать отсрочку» → экран отсрочки «По заявлению покупателя» →
// «Перенести платежи» → покупатель видит «Магазин перенёс платежи» и новый
// график; «Большой магазин» — блок и метка в очереди; отметка просрочки в
// карточке. Светлая и тёмная. Меняет данные демо: запускать после reset.sh.
//   node apps/web/scripts/shots-cycle-8.mjs [кабинет] [приложение] [папка]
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
const OUT = resolve(process.argv[4] ?? "docs/shots/phase-1/review-8");
mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = { errors: [], text: {} };
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});

async function tab(width, scheme = "light") {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e) => facts.errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") facts.errors.push(m.text());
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
async function tap(p, sel) {
  const el = await p.waitForSelector(sel, { visible: true, timeout: 20_000 });
  await el.click();
}
const button = (n) => `::-p-aria([name="${n}"][role="button"])`;

try {
  if (process.env.PART === "big") throw new Error("SKIP");
  // 1. Покупатель: просрочка → «трудно» → заявление.
  const buyer = await tab(390);
  await buyer.goto(`${C}/demo/buyer-overdue`, { waitUntil: "networkidle0" });
  await waitText(buyer, "Мне сейчас трудно платить");
  await shot(buyer, "review8-10-buyer-home-hardship-button-390");
  await tap(buyer, "::-p-text(Apple iPhone 13)");
  await waitText(buyer, "График");
  await shot(buyer, "review8-11-buyer-contract-hardship-button-390");
  await tap(buyer, button("Мне сейчас трудно платить"));
  await waitText(buyer, "Сумма долга не изменится");
  await shot(buyer, "review8-12-buyer-hardship-form-390");
  await tap(buyer, '::-p-aria([name="Задержали зарплату или нет работы"][role="radio"])');
  const field = await buyer.waitForSelector("textarea");
  await field.type("Зарплату задержали до 25-го, потом заплачу всё сразу");
  await shot(buyer, "review8-13-buyer-hardship-filled-390");
  await tap(buyer, button("Отправить магазину"));
  await waitText(buyer, "Магазин рассматривает");
  await shot(buyer, "review8-14-buyer-hardship-sent-390");
  await buyer.goto(`${C}/`, { waitUntil: "networkidle0" });
  await tap(buyer, "::-p-text(Apple iPhone 13)");
  await waitText(buyer, "Магазин рассматривает");
  await shot(buyer, "review8-15-buyer-contract-pending-390");

  // 2. Магазин: «Сегодня» → «Просят отсрочку» (390 и 1440, светлая и тёмная).
  for (const [w, scheme] of [
    [390, "light"],
    [1440, "light"],
    [1440, "dark"],
  ]) {
    const p = await tab(w, scheme);
    await p.goto(`${K}/demo/owner-electronics`, { waitUntil: "networkidle0" });
    await p.goto(`${K}/today`, { waitUntil: "networkidle0" });
    await waitText(p, "Просят отсрочку");
    await shot(p, `review8-20-electronics-today-hardship-${w}-${scheme}`);
    if (w === 390)
      facts.blockText = facts.text[`review8-20-electronics-today-hardship-${w}-${scheme}`];
    await p.browserContext().close();
  }

  // 3. «Дать отсрочку» по заявлению Евлоевой → экран E1.9 → «Перенести платежи».
  const owner = await tab(390);
  await owner.goto(`${K}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await owner.goto(`${K}/today`, { waitUntil: "networkidle0" });
  await waitText(owner, "Просят отсрочку");
  const grant = await owner.waitForSelector(
    "xpath/.//section[.//h2[contains(., 'Просят отсрочку')]]//li[contains(., 'Зарема')]//a[contains(., 'Дать отсрочку')]",
  );
  await grant.click();
  await waitText(owner, "По заявлению покупателя");
  await waitText(owner, "Сумма долга не изменилась");
  await shot(owner, "review8-21-restructure-from-hardship-390");
  await tap(owner, button("Больше платежей"));
  await sleep(1200);
  await waitText(owner, "Сумма долга не изменилась");
  await tap(owner, button("Перенести платежи"));
  await waitText(owner, "Готово");
  await shot(owner, "review8-22-restructure-done-390");
  // В «Сегодня» заявления Евлоевой больше нет, Цечоева — осталось.
  await owner.goto(`${K}/today`, { waitUntil: "networkidle0" });
  await waitText(owner, "Просят отсрочку");
  facts.afterGrant = await owner.evaluate(
    () =>
      [...document.querySelectorAll("section")]
        .find((s) => s.innerText.startsWith("Просят отсрочку"))
        ?.innerText.slice(0, 600) ?? "",
  );
  await shot(owner, "review8-23-today-after-grant-390");

  // 4. Покупатель видит «Магазин перенёс платежи» и новый график.
  await buyer.goto(`${C}/`, { waitUntil: "networkidle0" });
  await tap(buyer, "::-p-text(Apple iPhone 13)");
  await waitText(buyer, "Магазин перенёс платежи");
  await shot(buyer, "review8-24-buyer-granted-390");
  for (const scheme of ["dark"]) {
    const b = await tab(390, scheme);
    await b.goto(`${C}/demo/buyer-overdue`, { waitUntil: "networkidle0" });
    await tap(b, "::-p-text(Apple iPhone 13)");
    await waitText(b, "Магазин перенёс платежи");
    await shot(b, `review8-25-buyer-granted-390-${scheme}`);
    await b.browserContext().close();
  }

  // 5. Отказ и отметка: Цечоев — «Отказать» с причиной; отметка «трудности».
  await owner.goto(`${K}/contracts?q=${encodeURIComponent("Цечоев")}`, {
    waitUntil: "networkidle0",
  });
  await tap(owner, "xpath/.//main//a[contains(., 'Цечоев')]");
  await waitText(owner, "Заявление покупателя");
  await shot(owner, "review8-30-card-hardship-390");
  await tap(owner, button("Отметить просрочку"));
  await waitText(owner, "Причина — обязательно");
  await tap(owner, '::-p-aria([name="Злостная просрочка"][role="radio"])');
  // 10 дней просрочки: «злостная» — рано (с 30-го), и заявление ещё ждёт ответа.
  await waitText(owner, "Можно с 30 дней");
  await shot(owner, "review8-31-mark-blocked-390");
  await tap(owner, button("Отмена"));
  await tap(owner, button("Отказать"));
  await waitText(owner, "Отказать в отсрочке");
  await tap(owner, '::-p-aria([name="Магазин просит позвонить и договориться"][role="radio"])');
  await shot(owner, "review8-32-decline-dialog-390");
  await tap(owner, "xpath/.//dialog//button[@type='submit']");
  await waitText(owner, "Покупатель увидит ответ в приложении");
  await tap(owner, button("Готово"));
  await sleep(800);
  await tap(owner, button("Отметить просрочку"));
  await waitText(owner, "Причина — обязательно");
  const reason = await owner.waitForSelector("xpath/.//dialog//textarea");
  await reason.type("Задержали зарплату, обещал оплатить 20-го");
  await tap(owner, "xpath/.//dialog//button[@type='submit']");
  await waitText(owner, "Трудности");
  await shot(owner, "review8-33-card-marked-390");

  // 6. «Большой магазин»: блок и метка в очереди (1440).
  const big = await tab(1440);
  await big.goto(`${K}/demo/owner-big`, { waitUntil: "networkidle0" });
  await big.goto(`${K}/today`, { waitUntil: "networkidle0" });
  // Блок «Просят отсрочку»; метка в очереди — если должник в первых строках очереди.
  await waitText(big, "Просят отсрочку");
  await shot(big, "review8-40-big-today-1440-light");
  facts.bigBlock = await big.evaluate(
    () =>
      [...document.querySelectorAll("section")]
        .find((s) => s.innerText.startsWith("Просят отсрочку"))
        ?.innerText.slice(0, 400) ?? "",
  );
  await big.browserContext().close();
} catch (e) {
  if (e.message !== "SKIP") {
    facts.errors.push(`СБОЙ: ${e.message}`);
    console.error(e);
  }
}
if (process.env.PART === "big") {
  const big = await tab(1440);
  await big.goto(`${K}/demo/owner-big`, { waitUntil: "networkidle0" });
  await big.goto(`${K}/today`, { waitUntil: "networkidle0" });
  await waitText(big, "Просят отсрочку");
  await shot(big, "review8-40-big-today-1440-light");
  await big.browserContext().close();
}
{
  writeFileSync(
    `${OUT}/facts${process.env.PART ? `-${process.env.PART}` : ""}.json`,
    JSON.stringify(facts, null, 1),
  );
  await browser.close();
}
