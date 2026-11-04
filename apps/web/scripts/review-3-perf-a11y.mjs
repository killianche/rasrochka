// Разбор «слабый телефон и доступность» (docs/reviews/2026-11-04-weak-phone):
// скорость под замедлением, вес JS/CSS, axe-core в обеих темах, мастер
// «Добавить клиента» с клавиатуры, шрифт 200 %, русская локаль. Только замеры
// на живом демо (синтетические данные), ничего не меняет в коде.
//
//   node apps/web/scripts/review-3-perf-a11y.mjs <режим> [--ключ значение …]
//   режимы: perf | ext | a11y | keyboard | locale | all
//   --kabinet  адрес кабинета   (по умолчанию демо на этом сервере)
//   --demo     адрес главной демо
//   --out      папка снимков и JSON (docs/shots/phase-1/review-3)
//   --runs     прогонов на экран (3)
//   --session  файл с refresh-токеном владельца (ротируется — скрипт пишет новый);
//              нет файла — вход через /login по --phone с кодом dev из ответа API
//   --phone    10 цифр без +7 (9000000001 — владелец из demo-seed)
//   --ext      публичные экраны для сравнения через запятую
//   --lookup   номер для мастера «Добавить клиента» (10 цифр, синтетика)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, loadavg } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const HERE = dirname(fileURLToPath(import.meta.url));
const AXE = resolve(HERE, "../node_modules/axe-core/axe.min.js");

const mode = process.argv[2] ?? "all";
const opt = {};
for (let i = 3; i < process.argv.length; i += 2)
  opt[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const KABINET = (opt.kabinet ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io").replace(
  /\/$/,
  "",
);
const DEMO = (opt.demo ?? "https://rasrochka-demo.217-177-75-68.sslip.io").replace(/\/$/, "");
const OUT = resolve(opt.out ?? "docs/shots/phase-1/review-3");
const RUNS = Number(opt.runs ?? 3);
const SESSION_FILE = opt.session ?? null;
const PHONE = opt.phone ?? "9000000001";
const LOOKUP = opt.lookup ?? "9005550123";
const LANG_FLAG = opt.lang ?? "ru-RU";
const EXT = (opt.ext ?? "https://www.tbank.ru/,https://seller.ozon.ru/").split(",").filter(Boolean);
mkdirSync(OUT, { recursive: true });

// Слабый телефон: 390 × 844, DPR 3, мобильный UA; CPU ×4; «Slow 4G».
const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const UA =
  "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const NET = { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 };
const CPU = 4;

const log = (...a) => console.log("•", ...a);
const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};
const save = (name, data) => {
  writeFileSync(`${OUT}/${name}.json`, `${JSON.stringify(data, null, 2)}\n`);
  log("данные", `${OUT}/${name}.json`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  // --lang none — как браузер без русской локали (для сравнения поля даты).
  args: ["--no-sandbox", ...(LANG_FLAG === "none" ? [] : [`--lang=${LANG_FLAG}`])],
  env: { ...process.env, LANG: LANG_FLAG === "none" ? "C" : "ru_RU.UTF-8" },
  defaultViewport: VIEWPORT,
});

let refresh =
  SESSION_FILE && existsSync(SESSION_FILE) ? readFileSync(SESSION_FILE, "utf8").trim() : null;

async function newPage({ withSession }) {
  const page = await browser.newPage();
  // axe-core вставляется встроенным скриптом — строгий CSP кабинета его не пустит.
  if (mode === "a11y") await page.setBypassCSP(true);
  await page.setUserAgent(UA);
  if (LANG_FLAG !== "none") await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
  page.on("pageerror", (e) => log("pageerror:", e.message));
  await page.evaluateOnNewDocument(() => {
    window.__lcp = null;
    try {
      new PerformanceObserver((list) => {
        const e = list.getEntries().at(-1);
        window.__lcp = {
          t: e.startTime,
          el: e.element
            ? e.element.tagName +
              (e.element.id ? `#${e.element.id}` : "") +
              (e.element.className && typeof e.element.className === "string"
                ? `.${e.element.className.split(" ").slice(0, 2).join(".")}`
                : "")
            : null,
          size: e.size,
        };
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
  });
  if (withSession && refresh) {
    await page.evaluateOnNewDocument((token) => {
      // Вход кабинета — в localStorage, один на вкладки (D-078).
      if (location.origin.includes("kabinet") && !localStorage.getItem("rasrochka.refresh"))
        localStorage.setItem("rasrochka.refresh", token);
    }, refresh);
  }
  return page;
}

/** Сохранить ротированный refresh из вкладки. */
async function keepSession(page) {
  const now = await page
    .evaluate(() => localStorage.getItem("rasrochka.refresh"))
    .catch(() => null);
  if (now) {
    refresh = now;
    if (SESSION_FILE) writeFileSync(SESSION_FILE, `${now}\n`, { mode: 0o600 });
  }
}

async function loginByUi(page) {
  await page.goto(`${KABINET}/login`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#phone");
  await page.type("#phone", PHONE);
  await page.click("button[type=submit]");
  const hint = await page.waitForSelector("xpath/.//p[contains(., 'Код для разработки')]", {
    timeout: 15_000,
  });
  const code = (await hint.evaluate((el) => el.textContent ?? "")).replace(/\D/g, "");
  await page.type("input[autocomplete=one-time-code]", code);
  await page.waitForFunction(
    () => !location.pathname.startsWith("/login") && location.pathname !== "/",
    { timeout: 20_000 },
  );
  await keepSession(page);
}

async function sessionPage() {
  let page = await newPage({ withSession: true });
  if (!refresh) await loginByUi(page);
  else {
    await page.goto(`${KABINET}/today`, { waitUntil: "networkidle0" });
    if (new URL(page.url()).pathname === "/login") {
      log("refresh не принят — вход заново");
      // Старый токен больше не подкладываем: новая вкладка без него.
      await page.close();
      refresh = null;
      page = await newPage({ withSession: false });
      await loginByUi(page);
    }
  }
  await page.waitForSelector("main h1", { timeout: 20_000 });
  await keepSession(page);
  return page;
}

// ------------------------------------------------------------------ экраны

/** Готовность: заголовок экрана есть, скелетонов нет, плюс свой элемент. */
const READY = {
  login: "#phone",
  // «Сегодня» с данными: заголовок блока или пустое состояние (E1.5).
  today: "main h2",
  calculator: "#calc-price",
  products: "ul[aria-label] li a, ul[aria-label] li button",
  clients: "main ul li a[href^='/clients/']",
  card: "main h1",
  demo: "h1",
};

async function screens(page) {
  await page.goto(`${KABINET}/clients`, { waitUntil: "networkidle0" });
  await page.waitForSelector(READY.clients, { timeout: 20_000 });
  const cardPath = await page.$eval(READY.clients, (a) => a.getAttribute("href"));
  await keepSession(page);
  return [
    { id: "login", url: `${KABINET}/login`, session: false },
    { id: "today", url: `${KABINET}/today`, session: true },
    { id: "calculator", url: `${KABINET}/calculator`, session: true },
    { id: "products", url: `${KABINET}/products`, session: true },
    { id: "clients", url: `${KABINET}/clients`, session: true },
    { id: "card", url: `${KABINET}${cardPath}`, session: true },
    { id: "demo", url: `${DEMO}/`, session: false },
  ];
}

// ------------------------------------------------------------------ скорость

async function measure(page, url, ready, { throttle = true } = {}) {
  // Фоновая вкладка не рисует — FCP/LCP не будет.
  await page.bringToFront();
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (throttle) {
    await cdp.send("Network.emulateNetworkConditions", NET);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  }
  const req = new Map();
  cdp.on("Network.requestWillBeSent", (e) => {
    req.set(e.requestId, {
      url: e.request.url,
      method: e.request.method,
      type: e.type,
      start: e.timestamp,
      decoded: 0,
    });
  });
  cdp.on("Network.responseReceived", (e) => {
    const r = req.get(e.requestId);
    if (!r) return;
    const h = Object.fromEntries(
      Object.entries(e.response.headers).map(([k, v]) => [k.toLowerCase(), v]),
    );
    Object.assign(r, {
      type: e.type,
      status: e.response.status,
      mime: e.response.mimeType,
      encoding: h["content-encoding"] ?? null,
      protocol: e.response.protocol,
    });
  });
  cdp.on("Network.dataReceived", (e) => {
    const r = req.get(e.requestId);
    if (r) r.decoded += e.dataLength;
  });
  cdp.on("Network.loadingFinished", (e) => {
    const r = req.get(e.requestId);
    if (r) Object.assign(r, { encoded: e.encodedDataLength, end: e.timestamp });
  });
  const t0 = Date.now();
  let error = null;
  let readyAt = null;
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
    if (ready === "load") {
      await page.waitForFunction(() => document.readyState === "complete", { timeout: 90_000 });
      readyAt = await page.evaluate(() => performance.now());
    } else {
      readyAt = await page
        .waitForFunction(
          (sel) => {
            const el = document.querySelector(sel);
            if (!el || document.querySelector("main [aria-busy='true']")) return false;
            return performance.now();
          },
          { timeout: 90_000, polling: 50 },
          ready,
        )
        .then((h) => h.jsonValue());
    }
    await new Promise((r) => setTimeout(r, 2500));
  } catch (e) {
    error = e.message;
  }
  const wall = Date.now() - t0;
  const perf = await page
    .evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      return {
        fcp: fcp ? fcp.startTime : null,
        lcp: window.__lcp,
        dcl: nav ? nav.domContentLoadedEventEnd : null,
        load: nav ? nav.loadEventEnd : null,
        ttfb: nav ? nav.responseStart : null,
      };
    })
    .catch(() => ({}));
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }).catch(() => {});
  await cdp
    .send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
    .catch(() => {});
  await cdp.detach().catch(() => {});
  const list = [...req.values()].filter((r) => r.encoded !== undefined);
  const sum = (f) =>
    list
      .filter(f)
      .reduce((a, r) => ({ enc: a.enc + r.encoded, dec: a.dec + r.decoded, n: a.n + 1 }), {
        enc: 0,
        dec: 0,
        n: 0,
      });
  return {
    url,
    error,
    wallMs: wall,
    readyMs: readyAt,
    ...perf,
    js: sum((r) => r.type === "Script"),
    css: sum((r) => r.type === "Stylesheet"),
    font: sum((r) => r.type === "Font"),
    image: sum((r) => r.type === "Image"),
    api: sum((r) => r.type === "Fetch" || r.type === "XHR"),
    all: sum(() => true),
    requests: list.map((r) => ({
      url: r.url.length > 140 ? `${r.url.slice(0, 140)}…` : r.url,
      method: r.method,
      type: r.type,
      status: r.status,
      encoding: r.encoding,
      protocol: r.protocol,
      encoded: r.encoded,
      decoded: r.decoded,
      ms: r.end && r.start ? Math.round((r.end - r.start) * 1000) : null,
    })),
  };
}

async function perf() {
  const meta = {
    at: new Date().toISOString(),
    loadavg: loadavg(),
    cpus: cpus().length,
    viewport: VIEWPORT,
    ua: UA,
    net: NET,
    cpuRate: CPU,
    runs: RUNS,
  };
  const sp = await sessionPage();
  const list = await screens(sp);
  const anon = await newPage({ withSession: false });
  const results = {};
  for (const s of list) {
    const page = s.session ? sp : anon;
    results[s.id] = [];
    for (let i = 0; i < RUNS; i++) {
      const r = await measure(page, s.url, READY[s.id]);
      if (s.session) await keepSession(sp);
      results[s.id].push(r);
      log(
        s.id,
        `#${i + 1}`,
        `FCP ${Math.round(r.fcp ?? -1)}`,
        `LCP ${Math.round(r.lcp?.t ?? -1)}`,
        `ready ${Math.round(r.readyMs ?? -1)}`,
        `JS ${r.js.enc}/${r.js.dec}`,
        r.error ?? "",
      );
      if (i === 0) await page.screenshot({ path: `${OUT}/perf-${s.id}.png` });
    }
  }
  const table = Object.fromEntries(
    Object.entries(results).map(([id, runs]) => [
      id,
      {
        fcp: median(runs.map((r) => r.fcp)),
        lcp: median(runs.map((r) => r.lcp?.t)),
        lcpEl: runs[0].lcp?.el ?? null,
        ready: median(runs.map((r) => r.readyMs)),
        load: median(runs.map((r) => r.load)),
        jsEnc: runs[0].js.enc,
        jsDec: runs[0].js.dec,
        cssEnc: runs[0].css.enc,
        cssDec: runs[0].css.dec,
        fontEnc: runs[0].font.enc,
        apiN: runs[0].api.n,
        allEnc: runs[0].all.enc,
        errors: runs.map((r) => r.error).filter(Boolean),
        runs: runs.map((r) => ({ fcp: r.fcp, lcp: r.lcp?.t, ready: r.readyMs })),
      },
    ]),
  );
  save("perf-summary", { meta, table });
  save("perf-raw", { meta, results });
}

async function ext() {
  const meta = {
    at: new Date().toISOString(),
    loadavg: loadavg(),
    net: NET,
    cpuRate: CPU,
    runs: RUNS,
  };
  const out = {};
  for (const url of EXT) {
    const page = await newPage({ withSession: false });
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const r = await measure(page, url, "load");
      const info = await page
        .evaluate(() => ({
          title: document.title,
          h1: document.querySelector("h1")?.textContent?.trim().slice(0, 80) ?? null,
          text: document.body?.textContent?.slice(0, 200) ?? "",
        }))
        .catch(() => null);
      runs.push({ ...r, info });
      log(
        url,
        `#${i + 1}`,
        `FCP ${Math.round(r.fcp ?? -1)}`,
        `LCP ${Math.round(r.lcp?.t ?? -1)}`,
        `load ${Math.round(r.load ?? -1)}`,
        `JS ${r.js.enc}/${r.js.dec}`,
        r.error ?? "",
        info?.title ?? "",
      );
      if (i === 0) await page.screenshot({ path: `${OUT}/perf-ext-${new URL(url).hostname}.png` });
    }
    out[url] = {
      fcp: median(runs.map((r) => r.fcp)),
      lcp: median(runs.map((r) => r.lcp?.t)),
      load: median(runs.map((r) => r.load)),
      jsEnc: runs[0].js.enc,
      jsDec: runs[0].js.dec,
      jsN: runs[0].js.n,
      cssEnc: runs[0].css.enc,
      allEnc: runs[0].all.enc,
      info: runs[0].info,
      errors: runs.map((r) => r.error).filter(Boolean),
      runs: runs.map((r) => ({ fcp: r.fcp, lcp: r.lcp?.t, load: r.load, js: r.js.enc })),
    };
    await page.close();
  }
  save("perf-ext", { meta, out });
}

// ------------------------------------------------------------------ доступность

async function runAxe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      resultTypes: ["violations", "incomplete"],
    });
    const pick = (v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.length,
      examples: v.nodes.slice(0, 3).map((n) => ({
        target: n.target.join(" "),
        html: n.html.slice(0, 160),
        why: (n.any[0] ?? n.all[0] ?? n.none[0])?.message?.slice(0, 200) ?? null,
      })),
    });
    return { violations: r.violations.map(pick), incomplete: r.incomplete.map(pick) };
  });
}

async function setTheme(page, scheme) {
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
}

/** Шрифт 200 % от корня и проверка ширины на 390 и 320 px. */
async function bigText(page, id) {
  const res = await page.evaluate(async () => {
    const before = parseFloat(
      getComputedStyle(document.querySelector("h1") ?? document.body).fontSize,
    );
    document.documentElement.style.fontSize = "200%";
    await new Promise((r) => setTimeout(r, 400));
    const h = document.querySelector("h1") ?? document.body;
    const after = parseFloat(getComputedStyle(h).fontSize);
    const de = document.documentElement;
    // Элементы, вылезающие за правый край, и обрезанный текст.
    const vw = de.clientWidth;
    const over = [];
    const clipped = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 && over.length < 8)
        over.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 80),
          right: Math.round(r.right),
          text: el.textContent?.trim().slice(0, 40),
        });
      const cs = getComputedStyle(el);
      if (
        (cs.overflow === "hidden" || cs.textOverflow === "ellipsis" || cs.overflowX === "hidden") &&
        el.scrollWidth > el.clientWidth + 1 &&
        el.textContent?.trim() &&
        clipped.length < 8
      )
        clipped.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 80),
          text: el.textContent.trim().slice(0, 40),
          sw: el.scrollWidth,
          cw: el.clientWidth,
        });
    }
    return {
      h1Before: before,
      h1After: after,
      scrollWidth: de.scrollWidth,
      clientWidth: vw,
      hScroll: de.scrollWidth > vw,
      over,
      clipped,
    };
  });
  await page.screenshot({ path: `${OUT}/a11y-${id}-font200.png` });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  return res;
}

async function a11y() {
  const sp = await sessionPage();
  const list = await screens(sp);
  const anon = await newPage({ withSession: false });
  const out = {};
  for (const s of list) {
    const page = s.session ? sp : anon;
    out[s.id] = {};
    await page.bringToFront();
    for (const scheme of ["light", "dark"]) {
      await setTheme(page, scheme);
      await page.goto(s.url, { waitUntil: "networkidle0", timeout: 60_000 });
      await page.waitForSelector(READY[s.id], { timeout: 30_000 });
      await new Promise((r) => setTimeout(r, 1500));
      if (s.session) await keepSession(sp);
      out[s.id][scheme] = await runAxe(page);
      log(
        s.id,
        scheme,
        out[s.id][scheme].violations.map((v) => `${v.id}(${v.impact},${v.nodes})`).join(" ") ||
          "нарушений нет",
      );
      await page.screenshot({ path: `${OUT}/a11y-${s.id}-${scheme}.png` });
    }
    await setTheme(page, "light");
    out[s.id].font200 = await bigText(page, s.id);
    log(
      s.id,
      "200 %",
      JSON.stringify({
        h1: [out[s.id].font200.h1Before, out[s.id].font200.h1After],
        h: out[s.id].font200.hScroll,
        sw: out[s.id].font200.scrollWidth,
      }),
    );
    // Перекладка на 320 px (WCAG 1.4.10).
    await page.setViewport({ ...VIEWPORT, width: 320 });
    await new Promise((r) => setTimeout(r, 600));
    out[s.id].reflow320 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    await page.setViewport(VIEWPORT);
  }
  save("a11y-axe", out);
}

// ------------------------------------------------------------------ клавиатура

const describeActive = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: "BODY" };
  const cs = getComputedStyle(el);
  const labelled = el.getAttribute("aria-labelledby");
  const label =
    el.getAttribute("aria-label") ??
    (labelled
      ? labelled
          .split(" ")
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
      : null) ??
    (el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null) ??
    el.textContent;
  const desc = el.getAttribute("aria-describedby");
  return {
    tag: el.tagName,
    type: el.getAttribute("type"),
    role: el.getAttribute("role") ?? null,
    id: el.id || null,
    name: (label ?? "").replace(/\s+/g, " ").trim().slice(0, 60),
    href: el.getAttribute("href"),
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    boxShadow: cs.boxShadow === "none" ? "none" : cs.boxShadow.slice(0, 60),
    visibleFocus:
      (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none",
    focusVisible: el.matches(":focus-visible"),
    ariaInvalid: el.getAttribute("aria-invalid"),
    describedby: desc,
    description: desc
      ? desc
          .split(" ")
          .map((id) => document.getElementById(id)?.textContent ?? `(нет #${id})`)
          .join(" ")
          .trim()
          .slice(0, 120)
      : null,
  };
};

async function tabs(page, n, stop) {
  const seq = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press("Tab");
    const a = await page.evaluate(describeActive);
    seq.push(a);
    if (stop?.(a)) break;
  }
  return seq;
}

async function keyboard() {
  const sp = await sessionPage();
  await setTheme(sp, "light");
  const out = {};
  await sp.goto(`${KABINET}/clients`, { waitUntil: "networkidle0" });
  await sp.waitForSelector(READY.clients);
  await new Promise((r) => setTimeout(r, 1000));
  // Раздел «Клиенты»: от начала страницы до «Добавить клиента».
  out.clientsTabs = await tabs(sp, 40, (a) => a.href === "/clients/new");
  await sp.screenshot({ path: `${OUT}/a11y-kbd-clients-focus-add.png` });
  await sp.keyboard.press("Enter");
  await sp.waitForFunction(() => location.pathname === "/clients/new", { timeout: 10_000 });
  await sp.waitForSelector("#client-phone");
  await new Promise((r) => setTimeout(r, 800));
  out.afterEnterPath = await sp.evaluate(() => location.pathname);
  out.autoFocus = await sp.evaluate(describeActive);
  // Шаг 1: пустой номер → Enter.
  await sp.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 500));
  out.emptyPhone = {
    active: await sp.evaluate(describeActive),
    alerts: await sp.evaluate(() =>
      [...document.querySelectorAll("[role=alert],[role=status],[aria-live]")].map((e) => ({
        role: e.getAttribute("role"),
        live: e.getAttribute("aria-live"),
        text: e.textContent.trim().slice(0, 80),
      })),
    ),
  };
  await sp.screenshot({ path: `${OUT}/a11y-kbd-phone-error.png` });
  out.step1Tabs = await tabs(sp, 12);
  // Esc на шаге 1.
  await sp.focus("#client-phone");
  await sp.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 400));
  out.escStep1 = {
    path: await sp.evaluate(() => location.pathname),
    active: await sp.evaluate(describeActive),
  };
  // Номер → Enter → поиск.
  await sp.focus("#client-phone");
  await sp.keyboard.type(LOOKUP);
  await sp.keyboard.press("Enter");
  await sp.waitForFunction(
    () =>
      document.querySelector("#lastName, #link-last-name") ||
      (document.querySelector("a[href^='/clients/'][class]") &&
        !document.querySelector("#client-phone")),
    { timeout: 20_000 },
  );
  await new Promise((r) => setTimeout(r, 800));
  out.step2 = await sp.evaluate(() => ({
    form: document.querySelector("#lastName")
      ? "new"
      : document.querySelector("#link-last-name")
        ? "link"
        : "other",
    h2: document.querySelector("main h2")?.textContent ?? null,
  }));
  out.step2Active = await sp.evaluate(describeActive);
  await sp.screenshot({ path: `${OUT}/a11y-kbd-step2.png`, fullPage: true });
  // Порядок Tab по форме — до кнопки отправки.
  out.step2Tabs = await tabs(sp, 30, (a) => a.tag === "BUTTON" && a.type === "submit");
  await sp.screenshot({ path: `${OUT}/a11y-kbd-submit-focus.png` });
  // Enter на кнопке с пустыми полями → ошибки.
  await sp.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 700));
  out.submitEmpty = {
    path: await sp.evaluate(() => location.pathname),
    active: await sp.evaluate(describeActive),
    invalid: await sp.evaluate(() =>
      [...document.querySelectorAll("[aria-invalid=true]")].map((e) => {
        const d = e.getAttribute("aria-describedby");
        return {
          id: e.id,
          describedby: d,
          text: d ? document.getElementById(d)?.textContent?.trim() : null,
          alertInside: d ? !!document.getElementById(d)?.querySelector("[role=alert]") : null,
        };
      }),
    ),
    live: await sp.evaluate(() =>
      [...document.querySelectorAll("[role=alert],[aria-live]")].map((e) => ({
        role: e.getAttribute("role"),
        live: e.getAttribute("aria-live"),
        text: e.textContent.trim().slice(0, 80),
      })),
    ),
  };
  await sp.screenshot({ path: `${OUT}/a11y-kbd-submit-errors.png`, fullPage: true });
  // Enter в текстовом поле (Фамилия) — отправляет форму?
  await sp.focus("#lastName").catch(() => {});
  await sp.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 400));
  out.escStep2 = {
    path: await sp.evaluate(() => location.pathname),
    stillForm: await sp.evaluate(() => !!document.querySelector("#lastName")),
  };
  // Поле даты рождения: что видно в ru-RU.
  const date = await sp.$("#birthDate");
  if (date) {
    await date.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await date.click();
    await sp.keyboard.type("12051990");
    await new Promise((r) => setTimeout(r, 300));
    out.birthDate = await sp.evaluate(() => ({
      value: document.querySelector("#birthDate").value,
      lang: document.documentElement.lang,
      nav: navigator.language,
      navs: navigator.languages,
      intl: Intl.DateTimeFormat().resolvedOptions().locale,
    }));
    const box = await date.boundingBox();
    await sp.screenshot({
      path: `${OUT}/locale-birthdate-ru.png`,
      clip: { x: 0, y: Math.max(0, box.y - 60), width: 390, height: box.height + 100 },
    });
  }
  await keepSession(sp);
  // Диалог «Показать клиенту» в калькуляторе: открыть с клавиатуры и закрыть Esc.
  await sp.goto(`${KABINET}/calculator`, { waitUntil: "networkidle0" });
  await sp.waitForSelector("#calc-price");
  await sp.focus("#calc-price");
  await sp.keyboard.type("52468");
  await new Promise((r) => setTimeout(r, 1200));
  const showBtn = await sp.$("xpath/.//button[contains(., 'Показать клиенту')]");
  if (showBtn) {
    await showBtn.focus();
    await sp.keyboard.press("Enter");
    await new Promise((r) => setTimeout(r, 800));
    out.dialog = {
      open: await sp.evaluate(() => {
        const d = document.querySelector("[role=dialog],dialog[open]");
        return d
          ? {
              tag: d.tagName,
              role: d.getAttribute("role"),
              modal: d.getAttribute("aria-modal"),
              label: d.getAttribute("aria-label"),
            }
          : null;
      }),
      active: await sp.evaluate(describeActive),
    };
    out.dialogTabs = await tabs(sp, 6);
    await sp.screenshot({ path: `${OUT}/a11y-kbd-calc-dialog.png` });
    await sp.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 600));
    out.dialogAfterEsc = {
      open: await sp.evaluate(() => !!document.querySelector("[role=dialog],dialog[open]")),
      active: await sp.evaluate(describeActive),
    };
  } else out.dialog = "кнопки «Показать клиенту» нет";
  await keepSession(sp);
  save("a11y-keyboard", out);
}

// ------------------------------------------------------------------ локаль

async function locale() {
  const out = {};
  const anon = await newPage({ withSession: false });
  await anon.goto(`${KABINET}/login`, { waitUntil: "networkidle0" });
  out.env = await anon.evaluate(() => ({
    nav: navigator.language,
    navs: navigator.languages,
    intl: Intl.DateTimeFormat().resolvedOptions().locale,
    numberDefault: new Intl.NumberFormat().format(52468.5),
    dateDefault: new Date(Date.UTC(1990, 4, 12)).toLocaleDateString(),
    htmlLang: document.documentElement.lang,
  }));
  // Тот же системный элемент <input type=date>, что в форме клиента, — значение 1990-05-12.
  await anon.evaluate(() => {
    const box = document.createElement("div");
    box.id = "locale-probe";
    box.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff;padding:16px;font:16px system-ui";
    box.innerHTML =
      '<div>lang="ru" (как в кабинете):</div><input type="date" value="1990-05-12" style="font-size:18px;padding:8px"><div lang="en-US" style="margin-top:12px">lang="en-US":</div><input lang="en-US" type="date" value="1990-05-12" style="font-size:18px;padding:8px">';
    document.body.append(box);
  });
  await anon.screenshot({
    path: `${OUT}/locale-date-probe-${LANG_FLAG}.png`,
    clip: { x: 0, y: 0, width: 390, height: 200 },
  });
  await anon.close();
  // Суммы в калькуляторе и товарах.
  const sp = await sessionPage();
  await sp.goto(`${KABINET}/calculator`, { waitUntil: "networkidle0" });
  await sp.waitForSelector("#calc-price");
  await sp.focus("#calc-price");
  await sp.keyboard.type("52468");
  await new Promise((r) => setTimeout(r, 1500));
  const money = () => {
    const text = document.querySelector("main")?.textContent ?? "";
    const found = [...new Set(text.match(/\d[\d\s  ]*(?:[.,]\d+)?\s?(?:₽|%|мес\.?)/g) ?? [])].slice(
      0,
      15,
    );
    return found.map((s) => ({
      s,
      codes: [...s]
        .filter((c) => /\s/.test(c))
        .map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`),
    }));
  };
  out.calculator = {
    field: await sp.$eval("#calc-price", (el) => el.value),
    money: await sp.evaluate(money),
  };
  await sp.screenshot({ path: `${OUT}/locale-calculator.png` });
  await sp.goto(`${KABINET}/products`, { waitUntil: "networkidle0" });
  await sp.waitForSelector(READY.products);
  await new Promise((r) => setTimeout(r, 1000));
  out.products = { money: await sp.evaluate(money) };
  await sp.screenshot({ path: `${OUT}/locale-products.png` });
  await keepSession(sp);
  save(`locale-${LANG_FLAG}`, out);
}

try {
  if (mode === "perf" || mode === "all") await perf();
  if (mode === "ext" || mode === "all") await ext();
  if (mode === "a11y" || mode === "all") await a11y();
  if (mode === "keyboard" || mode === "all") await keyboard();
  if (mode === "locale" || mode === "all") await locale();
} finally {
  await browser.close();
}
