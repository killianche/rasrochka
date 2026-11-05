// Цикл 7 в браузере (демо). E1.9: отсрочка у Евлоевой → покупатель по ссылке
// видит новый график → досрочное закрытие со скидкой → покупатель видит
// «Закрытые» → возврат после двух платежей и прощение части → отмена свежего
// договора. E1.9б: «Большой магазин» — «Сегодня» с очередью «С кого начинать»,
// прогнозом и возрастом долга; «Договоры» с просрочкой и поиск по части
// фамилии — с замерами времени. 390 и 1440 px, светлая и тёмная.
// Меняет данные демо: запускать после сброса (reset.sh). Номера договоров
// берутся из базы демо:
//   OPS=$(docker exec rasrochka-demo-pg psql -U postgres -d rasrochka -Atc "…") \
//   node apps/web/scripts/shots-cycle-7.mjs [кабинет] [приложение] [папка]
// Без OPS — договоры ищутся в списке по фамилии клиента.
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
const OUT = resolve(process.argv[4] ?? "docs/shots/phase-1/review-7");
mkdirSync(OUT, { recursive: true });

// «вид|id» построчно: restructure, payoff, return, forgive, cancel.
const OPS = Object.fromEntries(
  (process.env.OPS ?? "")
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("|")),
);

const log = (...a) => console.log("•", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const facts = { errors: [] };
const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});

async function tab(width, scheme = "light") {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e) => {
    facts.errors.push(e.message);
    log("pageerror:", e.message);
  });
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
  await sleep(700);
  const vp = p.viewport();
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  if (vp && h > vp.height) await p.setViewport({ ...vp, height: Math.min(h + 40, 7000) });
  await sleep(300);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  if (vp) await p.setViewport(vp);
  log("снимок", name);
}
const waitText = (p, t, timeout = 30_000) =>
  p.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, t);
async function tap(p, sel) {
  const el = await p.waitForSelector(sel, { visible: true, timeout: 20_000 });
  await el.click();
}
const button = (n) => `::-p-aria([name="${n}"][role="button"])`;
const menuItem = (n) => `::-p-aria([name="${n}"][role="menuitem"])`;
/** Время от перехода до появления текста, мс. */
async function timed(p, url, until) {
  const t0 = Date.now();
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await waitText(p, until);
  return Date.now() - t0;
}
async function login(p, who) {
  await p.goto(`${K}/demo/${who}`, { waitUntil: "networkidle0" });
  await p.waitForSelector("main h1", { timeout: 30_000 });
}
/** Карточка договора: по id из OPS или первой строкой поиска по фамилии. */
async function openContract(p, kind, lastName) {
  if (OPS[kind]) {
    await p.goto(`${K}/contracts/${OPS[kind]}`, { waitUntil: "networkidle0" });
  } else {
    await p.goto(`${K}/contracts?q=${encodeURIComponent(lastName)}`, { waitUntil: "networkidle0" });
    await tap(p, `xpath/.//main//a[contains(., '${lastName}')]`);
  }
  await waitText(p, "Ещё");
}
async function operation(p, kind, lastName, item, ready = "Было") {
  await openContract(p, kind, lastName);
  await tap(p, button("Ещё действия с договором"));
  await tap(p, menuItem(item));
  await waitText(p, ready);
}

try {
  // ------------------------------------------------ E1.9б: «Большой магазин»
  for (const [w, scheme] of [
    [390, "light"],
    [1440, "light"],
    [1440, "dark"],
  ]) {
    const p = await tab(w, scheme);
    await login(p, "owner-big");
    const ms = await timed(p, `${K}/today`, "С кого начинать");
    await waitText(p, "Придёт по графику");
    facts[`today-${w}-${scheme}-ms`] = ms;
    await shot(p, `review7-01-big-today-${w}-${scheme}`);
    if (w === 1440 && scheme === "light") {
      facts.queueRows = await p.evaluate(
        () =>
          [...document.querySelectorAll("section")]
            .find((s) => s.innerText.startsWith("С кого начинать"))
            ?.querySelectorAll("li").length ?? 0,
      );
      facts.queueText = await p.evaluate(
        () =>
          [...document.querySelectorAll("section")]
            .find((s) => s.innerText.startsWith("С кого начинать"))
            ?.innerText.slice(0, 600) ?? "",
      );
      facts.forecastText = await p.evaluate(
        () =>
          [...document.querySelectorAll("section")]
            .find((s) => s.innerText.startsWith("Придёт по графику"))
            ?.innerText.slice(0, 500) ?? "",
      );
      facts.agingText = await p.evaluate(
        () =>
          [...document.querySelectorAll("section")].find((s) =>
            s.innerText.startsWith("Возраст долга"),
          )?.innerText ?? "",
      );
      facts.dayTotal = await p.evaluate(
        () =>
          [...document.querySelectorAll("section")].find((s) => s.innerText.startsWith("Итог дня"))
            ?.innerText ?? "",
      );
      facts["contracts-ms"] = await timed(p, `${K}/contracts`, "А-");
      facts["overdue-ms"] = await timed(p, `${K}/contracts?overdue=%221%22`, "просроч");
      await shot(p, "review7-02-big-contracts-overdue-1440-light");
      // Поиск по части фамилии: ввод → строки.
      await p.goto(`${K}/contracts`, { waitUntil: "networkidle0" });
      const search = await p.waitForSelector("input[type=search]");
      const t0 = Date.now();
      await search.type("Хам");
      await p.waitForFunction(() => new URL(location.href).searchParams.get("q") !== null, {
        timeout: 10_000,
      });
      await p.waitForNetworkIdle({ idleTime: 300 });
      facts["search-ms"] = Date.now() - t0;
      facts.searchRows = await p.evaluate(() => document.querySelectorAll("main li a").length);
      await shot(p, "review7-03-big-search-1440-light");
    }
    await p.browserContext().close();
  }

  // ------------------------------------------------ E1.9: операции у «Электроники»
  const owner = await tab(390, "light");
  await login(owner, "owner-electronics");

  // 1. Отсрочка у Евлоевой (просрочка, частично оплаченный платёж).
  await operation(owner, "restructure", "Евлоева", "Отсрочка");
  await waitText(owner, "Сумма долга не изменилась");
  await shot(owner, "review7-10-restructure-before-390");
  await tap(owner, button("Больше платежей"));
  await sleep(1200);
  await waitText(owner, "Сумма долга не изменилась");
  await shot(owner, "review7-11-restructure-preview-390");
  await tap(owner, button("Перенести платежи"));
  await waitText(owner, "Готово");
  await shot(owner, "review7-12-restructure-done-390");

  // 2. Покупатель видит новый график и строку истории.
  const buyer = await tab(390, "light");
  await buyer.goto(`${C}/demo/buyer-overdue`, { waitUntil: "networkidle0" });
  await sleep(2500);
  await tap(buyer, "::-p-text(Apple iPhone 13)");
  await waitText(buyer, "перенёс платежи");
  await shot(buyer, "review7-13-buyer-new-schedule-390");

  // 3. Досрочно со скидкой: весь остаток, владелец прощает 1 000 ₽.
  await operation(owner, "payoff", "Евлоева", "Досрочное погашение");
  const discount = await owner.waitForSelector("::-p-aria(Скидка магазина)");
  await discount.type("1000");
  await sleep(1500);
  await waitText(owner, "Долг уменьшится на");
  await shot(owner, "review7-14-payoff-discount-390");
  await tap(
    owner,
    "xpath/.//button[starts-with(normalize-space(.), 'Принять') and contains(., 'закрыть договор')]",
  );
  await waitText(owner, "Готово");
  await shot(owner, "review7-15-payoff-done-390");

  // 4. Покупатель: договор — в «Закрытых».
  await buyer.goto(`${C}/demo/buyer-overdue`, { waitUntil: "networkidle0" });
  await sleep(2500);
  await shot(buyer, "review7-16-buyer-closed-390");

  // 5. Возврат после двух платежей (Галаев, стиральная машина).
  await operation(owner, "return", "Галаев", "Возврат товара");
  await waitText(owner, "Вернуть клиенту");
  await shot(owner, "review7-17-return-preview-390");
  await tap(owner, button("Оформить возврат"));
  await waitText(owner, "Готово");
  await shot(owner, "review7-18-return-done-390");

  // 6. Простить часть (Мальсагова).
  await operation(owner, "forgive", "Мальсагова", "Простить часть долга", "Сколько простить");
  const amount = await owner.waitForSelector("::-p-aria(Сколько простить)");
  await amount.type("1500");
  await sleep(1500);
  await waitText(owner, "Долг уменьшится на");
  await shot(owner, "review7-19-forgive-preview-390");

  // 7. Отмена свежего договора (первые сутки, без платежей).
  await openContract(owner, "cancel", "Галаев");
  await tap(owner, button("Ещё действия с договором"));
  await shot(owner, "review7-20-more-menu-390");
  await tap(owner, menuItem("Отменить договор"));
  await waitText(owner, "Отменить договор?");
  const reason = await owner.$("textarea");
  if (reason) await reason.type("Клиент передумал в магазине");
  await tap(owner, `xpath/.//dialog//button[normalize-space(.)='Отменить договор']`);
  await waitText(owner, "Отменён");
  await shot(owner, "review7-21-cancelled-390");

  // Тёмная тема и ПК: экран отсрочки у другого договора — только вид.
  const wide = await tab(1440, "dark");
  await login(wide, "owner-electronics");
  await operation(wide, "forgive", "Мальсагова", "Отсрочка");
  await waitText(wide, "Сумма долга не изменилась");
  await shot(wide, "review7-22-restructure-1440-dark");
} catch (e) {
  facts.failed = String(e?.stack ?? e);
  log("ОШИБКА:", e?.message ?? e);
} finally {
  writeFileSync(`${OUT}/facts.json`, JSON.stringify(facts, null, 2));
  await browser.close();
}
console.log(JSON.stringify(facts, null, 2));
if (facts.failed) process.exit(1);
