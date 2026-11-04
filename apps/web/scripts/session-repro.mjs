// «Кабинет выкидывает на вход» (разбор 2026-11-04, угол 1): прогоны на
// локальном стенде (session-stand.sh) с журналом каждого /auth/refresh —
// вкладка, время, какой токен ушёл (id сессии и начало секрета), что
// вернулось, оборван ли запрос.
//   node apps/web/scripts/session-repro.mjs [--scenario print|tabs|reload|all] [--runs 20]
//     [--base http://127.0.0.1:4190] [--json файл]
// print  — договор → «Распечатать» (вкладка PDF) → карточка → ещё переход → F5;
// tabs   — две вкладки кабинета одной сессии, у обеих истёк access (401);
// reload — F5 сразу после входа, пока обновление сессии ещё в пути.
// Итог прогона: «вышли» — кабинет оказался на /login; в журнале видно почему.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((p) => p.trim().split(/\s+/)),
);
const BASE = args.base ?? "http://127.0.0.1:4190";
const RUNS = Number(args.runs ?? 20);
const SCENARIOS =
  (args.scenario ?? "all") === "all" ? ["print", "tabs", "reload"] : [args.scenario];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (...a) => process.env.STEPS && console.log("   шаг:", ...a);
const T0 = Date.now();
const events = [];

/** «id сессии (8).секрет (6)» — сравнить, какой токен ушёл и какой пришёл. */
const short = (token) => {
  if (typeof token !== "string") return "—";
  const [sid, secret] = token.split(".");
  return `${sid?.slice(0, 8)}.${secret?.slice(0, 6)}`;
};

function watch(page, tab, run) {
  page.on("request", (req) => {
    if (!req.url().endsWith("/v1/auth/refresh")) return;
    const ev = { run, tab, at: Date.now() - T0, sent: "—", status: "в пути", got: "—", code: "" };
    events.push(ev);
    req.__ev = ev;
    // Тело fetch не всегда приходит вместе с событием — дочитываем.
    Promise.resolve(req.postData() ?? req.fetchPostData())
      .then((body) => {
        ev.sent = short(JSON.parse(body ?? "{}").refreshToken);
      })
      .catch(() => {});
  });
  page.on("requestfinished", async (req) => {
    const ev = req.__ev;
    if (!ev) return;
    const res = req.response();
    ev.status = String(res?.status() ?? "?");
    try {
      const body = await res.json();
      ev.got = short(body.refreshToken);
      ev.code = body.error?.code ?? "";
    } catch {}
  });
  page.on("requestfailed", (req) => {
    const ev = req.__ev;
    if (!ev) return;
    ev.status = `оборван (${req.failure()?.errorText ?? "?"})`;
  });
}

const onLogin = (page) => page.evaluate(() => location.pathname.startsWith("/login"));
const waitApp = (page) =>
  page.waitForFunction(
    () =>
      !location.pathname.startsWith("/demo/") &&
      document.querySelector("main h1, h1") !== null &&
      !document.querySelector(".boot"),
    { timeout: 30_000 },
  );
/**
 * Нажать ссылку или кнопку с текстом. Опросом, а не waitForSelector: фоновая
 * вкладка в безголовом Chrome не рисует кадры, ожидание по кадрам там висит.
 */
const clickText = async (page, text) => {
  const until = Date.now() + 20_000;
  while (Date.now() < until) {
    const clicked = await page.evaluate((needle) => {
      const el = [...document.querySelectorAll("a, button")].find((e) =>
        e.textContent?.includes(needle),
      );
      el?.click();
      return el !== undefined;
    }, text);
    if (clicked) return;
    await sleep(200);
  }
  throw new Error(`нет «${text}» на ${page.url()}`);
};

async function signIn(page) {
  await page.goto(`${BASE}/demo/owner-electronics`, { waitUntil: "networkidle0" });
  await waitApp(page);
}

/** Договор → «Распечатать» (новая вкладка PDF) → карточка → «Клиенты» → F5 → «Договоры». */
async function runPrint(browser, run) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  watch(page, "основная", run);
  ctx.on("targetcreated", async (target) => {
    const other = await target.page().catch(() => null);
    if (other) watch(other, "PDF", run);
  });
  try {
    await signIn(page);
    await page.goto(`${BASE}/contracts`, { waitUntil: "networkidle0" });
    await clickText(page, "А-000001");
    const opened = new Promise((resolve) => ctx.once("targetcreated", resolve));
    await clickText(page, "Распечатать");
    const target = await Promise.race([opened, sleep(8000)]);
    const pdf = target ? await target.page().catch(() => null) : null;
    await sleep(1500);
    await pdf?.close().catch(() => {});
    await page.bringToFront();
    await clickText(page, "Клиенты");
    await sleep(800);
    await page.reload({ waitUntil: "networkidle0" });
    await waitApp(page);
    await clickText(page, "Договоры");
    await sleep(1200);
    return (await onLogin(page)) ? "вышли" : "в кабинете";
  } finally {
    await ctx.close();
  }
}

/**
 * Две вкладки одной сессии: вторая открыта из первой (как «Дублировать
 * вкладку» или открытие из кабинета) — Chrome копирует ей sessionStorage. У
 * обеих access истёк: сервер отвечает 401 на первый запрос каждой вкладки.
 */
async function runTabs(browser, run) {
  const ctx = await browser.createBrowserContext();
  const first = await ctx.newPage();
  await first.setViewport({ width: 1440, height: 900 });
  watch(first, "вкладка 1", run);
  try {
    await signIn(first);
    step("вошли");
    const created = new Promise((resolve) => ctx.once("targetcreated", resolve));
    // Ничего не возвращаем: объект окна не передаётся обратно в скрипт.
    await first.evaluate((url) => {
      window.open(url, "_blank");
    }, `${BASE}/clients`);
    step("открыли вторую");
    const second = await (await created).page();
    step("есть страница");
    watch(second, "вкладка 2", run);
    await second.waitForNetworkIdle({ idleTime: 500, timeout: 30_000 });
    step("вторая загрузилась");
    // Истёкший access: первый запрос к API (кроме входа) в каждой вкладке — 401.
    for (const page of [first, second]) {
      await page.setRequestInterception(true);
      let expired = true;
      page.on("request", (req) => {
        if (req.isInterceptResolutionHandled()) return;
        const url = req.url();
        if (expired && url.includes("/v1/") && !url.includes("/v1/auth/")) {
          expired = false;
          return req.respond({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "auth.token_expired", message: "истёк" } }),
          });
        }
        return req.continue();
      });
    }
    // Обе вкладки идут в API одновременно — как после перерыва у прилавка.
    step("перехват включён");
    await Promise.all([clickText(first, "Договоры"), clickText(second, "Договоры")]);
    step("нажали");
    await sleep(2500);
    await clickText(first, "Клиенты").catch(() => {});
    await clickText(second, "Клиенты").catch(() => {});
    await sleep(1500);
    const out = [await onLogin(first), await onLogin(second)];
    return out.some(Boolean)
      ? `вышли (${out.map((x) => (x ? "вход" : "ок")).join(", ")})`
      : "в кабинете";
  } finally {
    await ctx.close();
  }
}

/** F5 сразу после входа: обновление сессии в пути, ответ теряется вместе со страницей. */
async function runReload(browser, run) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844 });
  watch(page, "основная", run);
  try {
    await signIn(page);
    // Как продавец, дважды нажавший «Обновить» на медленной связи.
    const refreshing = page.waitForRequest((r) => r.url().endsWith("/v1/auth/refresh"), {
      timeout: 20_000,
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await refreshing;
    await page.reload({ waitUntil: "networkidle0" });
    await sleep(1500);
    await page.reload({ waitUntil: "networkidle0" });
    await sleep(1000);
    return (await onLogin(page)) ? "вышли" : "в кабинете";
  } finally {
    await ctx.close();
  }
}

const RUNNERS = { print: runPrint, tabs: runTabs, reload: runReload };
const browser = await puppeteer.launch({
  executablePath: CHROME,
  // Фоновые вкладки не притормаживать: обе вкладки работают одновременно.
  args: [
    "--no-sandbox",
    "--lang=ru-RU",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
  protocolTimeout: 60_000,
});
const summary = {};
try {
  for (const scenario of SCENARIOS) {
    let out = 0;
    for (let run = 1; run <= RUNS; run += 1) {
      const result = await RUNNERS[scenario](browser, `${scenario}#${run}`).catch(
        (e) => `сбой скрипта: ${e.message.split("\n")[0]}`,
      );
      if (result !== "в кабинете") out += 1;
      console.log(`${scenario} #${run}: ${result}`);
      if (result !== "в кабинете") {
        for (const ev of events.filter((e) => e.run === `${scenario}#${run}`)) {
          console.log(
            `    ${String(ev.at).padStart(7)} мс  ${ev.tab.padEnd(9)} ушёл ${ev.sent} → ${ev.status} ${ev.got} ${ev.code}`,
          );
        }
      }
    }
    summary[scenario] = { runs: RUNS, signedOut: out };
    console.log(`== ${scenario}: вышли ${out} из ${RUNS}`);
  }
} finally {
  await browser.close();
}
if (args.json) writeFileSync(args.json, JSON.stringify({ summary, events }, null, 2));
process.exitCode = Object.values(summary).some((s) => s.signedOut > 0) ? 1 : 0;
