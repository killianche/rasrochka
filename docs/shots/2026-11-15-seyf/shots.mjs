// Перенос «Ночного сейфа» (D-144): телефонные снимки веб-кабинета 390×844 @2x в теме
// «Сейф» — локальная сборка этой рабочей копии поверх API демо (синтетические данные).
//   (cd apps/web && VITE_DEMO_LOGIN=1 npx vite build --configLoader runner --outDir /tmp/seyf/dist)
//   DIST=/tmp/seyf/dist node docs/shots/2026-11-15-seyf/shots.mjs stage1
// Страница открывается на домене демо-кабинета, файлы приложения подменяются из DIST
// (перехват запросов), /v1 идёт на демо. Темы в хранилище нет — кабинет сам берёт «Сейф».
// Этап 4 (новое «Сегодня», поле paidToday): API демо ещё старый — /v1 отвечает API
// этой рабочей копии на копии демо-базы с новыми миграциями (API=http://127.0.0.1:3298):
//   API=http://127.0.0.1:3298 DIST=/tmp/stage4/dist node docs/shots/2026-11-15-seyf/shots.mjs stage4
// Этап 5 — то же на одноразовой базе: миграции рабочей копии + scripts/demo-seed.ts.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core");
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const STAGE = process.argv[2] ?? "stage1";
const OUT = join(resolve(import.meta.dirname), STAGE);
const DIST = resolve(process.env.DIST ?? join(import.meta.dirname, "../../../apps/web/dist"));
const ORIGIN = "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const LOGIN = "/demo/owner-electronics";
const API = process.env.API ?? null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
};

async function intercept(page) {
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const url = new URL(req.url());
    if (API && url.origin === ORIGIN && url.pathname.startsWith("/v1/")) {
      // /v1 — в API рабочей копии: метод, заголовки и тело как есть (кроме host).
      const { host: _host, ...headers } = req.headers();
      const res = await fetch(`${API}${url.pathname}${url.search}`, {
        method: req.method(),
        headers,
        body: ["GET", "HEAD"].includes(req.method())
          ? undefined
          : (req.postData() ?? (req.hasPostData() ? await req.fetchPostData() : undefined)),
      });
      const out = {};
      res.headers.forEach((v, k) => {
        if (k !== "content-encoding" && k !== "content-length") out[k] = v;
      });
      req.respond({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
      return;
    }
    if (url.origin !== ORIGIN || url.pathname.startsWith("/v1/")) {
      req.continue();
      return;
    }
    let file = join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, "index.html");
    req.respond({
      status: 200,
      contentType: TYPES[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
}

const open = async (page, path) => {
  await page.goto(`${ORIGIN}${path}`, { waitUntil: "networkidle2", timeout: 60_000 });
  await sleep(2500);
};

/** Окна: имя файла → как до него дойти. */
const SCREENS = [
  ["1-segodnya", (page) => open(page, "/today")],
  ["2-pokupateli", (page) => open(page, "/contracts")],
  [
    "3-eshche",
    async (page) => {
      await open(page, "/today");
      await (await page.waitForSelector("nav button[aria-haspopup=dialog]")).click();
      await sleep(1500);
    },
  ],
  [
    "4-dogovor",
    async (page) => {
      await open(page, "/contracts");
      // Первая рассрочка списка (не мастер «/contracts/new»).
      const href = await page.$$eval('main a[href^="/contracts/"]', (links) =>
        links.map((a) => a.getAttribute("href")).find((h) => /^\/contracts\/[0-9a-f-]{36}$/.test(h)),
      );
      await open(page, href);
    },
  ],
];

/** Раскрыть вторую карточку стопки «Просрочено» (нажатие на её шапку). */
const openSecondLate = async (page) => {
  const heads = await page.$$("#today-late li > button[aria-expanded]");
  if (heads.length < 2) throw new Error("в стопке «Просрочено» меньше двух карточек");
  await heads[1].evaluate((b) => b.scrollIntoView({ block: "center" }));
  await heads[1].click();
  await sleep(900);
};

/** Тема по выбору человека (ключ lib/theme.ts) — «Небо» и «Тетрадь» тоже должны читаться. */
const withTheme = (theme) => async (page) => {
  await page.evaluate((t) => localStorage.setItem("rasrochka.theme", t), theme);
  await open(page, "/today");
  await page.evaluate(() => document.querySelector("#today-late")?.scrollIntoView());
  await sleep(600);
};

/** Этап 4: «Сегодня» на телефоне целиком, вторая карточка раскрыта, темы, компьютер. */
const STAGE4 = [
  [
    "1-segodnya",
    async (page) => {
      // Весь экран одним снимком: окно высотой со страницу — нижнее меню остаётся внизу,
      // а не ложится поверх середины (как при fullPage).
      await open(page, "/today");
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewport({ width: 390, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await sleep(800);
    },
  ],
  [
    "1a-segodnya-ekran",
    async (page) => {
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await open(page, "/today");
    },
  ],
  [
    "2-segodnya-vtoraya-raskryta",
    async (page) => {
      await open(page, "/today");
      await openSecondLate(page);
    },
  ],
  [
    "2a-krupnyy-shrift",
    async (page) => {
      // Крупный шрифт (Dynamic Type: размеры в rem) — шапки стопки не прячутся.
      await open(page, "/today");
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "150%";
        document.querySelector("#today-late")?.scrollIntoView();
      });
      await sleep(800);
    },
  ],
  ["3-nebo", withTheme("nebo")],
  ["4-tetrad", withTheme("tetrad")],
  [
    "5-segodnya-1440",
    async (page) => {
      await page.evaluate(() => localStorage.removeItem("rasrochka.theme"));
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await open(page, "/today");
    },
    { fullPage: true },
  ],
];

/** Этап 5 — «Покупатели» стопками (API рабочей копии: paymentsLeft, onTime). */
const STAGE5 = [
  ["1-pokupateli", (page) => open(page, "/clients")],
  ["1a-pokupateli-ves-ekran", (page) => open(page, "/clients"), { fullPage: true }],
  [
    "2-prosrochka",
    async (page) => {
      await open(page, "/clients");
      const chip = await page.waitForSelector("::-p-xpath(//label[starts-with(normalize-space(.), 'Просрочка')])");
      await chip.click();
      await sleep(1000);
    },
    { fullPage: true },
  ],
  [
    "3-pokupateli-1440",
    async (page) => {
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await open(page, "/clients");
    },
    { fullPage: true },
  ],
];

/** Этапы 5а–5в (16.11.2026) — демо уже на этом коде: DIST=/opt/rasrochka-demo/current/apps/web/dist. */
const STAGE5V = [
  ["1-segodnya", (page) => open(page, "/today"), { fullPage: true }],
  ["2-pokupateli", (page) => open(page, "/clients"), { fullPage: true }],
  [
    "3-prosrochka",
    async (page) => {
      await open(page, "/clients");
      const chip = await page.waitForSelector("::-p-xpath(//label[starts-with(normalize-space(.), 'Просрочка')])");
      await chip.click();
      await sleep(1000);
    },
  ],
  ["4-otchet", (page) => open(page, "/reports"), { fullPage: true }],
  [
    "5-eshche",
    async (page) => {
      await open(page, "/today");
      const more = await page.waitForSelector("::-p-xpath(//nav//button[normalize-space(.)='Ещё'])");
      await more.click();
      await sleep(1200);
    },
  ],
];

/** Этап 6 (16.11.2026) — карточка покупателя: просрочка, два договора, спокойный, крупный шрифт. */
const person = (id) => (page) => open(page, `/clients/${id}`);
const STAGE6 = [
  ["1-beslan", person("424b264d-ec2b-45c4-bcae-15f3f7ca7a8a"), { fullPage: true }],
  ["1a-beslan-ekran", person("424b264d-ec2b-45c4-bcae-15f3f7ca7a8a")],
  ["2-zarema", person("9b01affc-4221-4099-9910-03c8c579ba9d"), { fullPage: true }],
  ["3-kotiev", person("d1e18796-986d-471a-9fb1-c5756ccebc06"), { fullPage: true }],
  ["4-hava", person("c8c0d92d-674d-4fa5-96e1-6ef180c2510a"), { fullPage: true }],
  [
    "5-beslan-krupnyy-shrift",
    async (page) => {
      await person("424b264d-ec2b-45c4-bcae-15f3f7ca7a8a")(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "150%";
      });
      await sleep(800);
    },
  ],
];

/** Этап 8 (16.11.2026) — «Заявки» и «Отчёт» в «Сейфе». */
const STAGE8 = [
  ["1-zayavki", (page) => open(page, "/requests"), { fullPage: true }],
  [
    "2-zayavki-vse",
    async (page) => {
      await open(page, "/requests");
      const all = await page.waitForSelector("::-p-xpath(//label[starts-with(normalize-space(.), 'Все')])");
      await all.click();
      await sleep(1500);
    },
    { fullPage: true },
  ],
  ["3-otchet", (page) => open(page, "/reports"), { fullPage: true }],
];

/** «Сейф · день» (D-147, 16.11.2026) — светлая пара «Сейфа» на тех же экранах. */
const day = (path) => async (page) => {
  await page.evaluate(() => localStorage.setItem("rasrochka.theme", "seyfDay"));
  await open(page, path);
};
const DAY = [
  ["1-segodnya", day("/today"), { fullPage: true }],
  ["2-pokupateli", day("/clients"), { fullPage: true }],
  ["3-beslan", day("/clients/424b264d-ec2b-45c4-bcae-15f3f7ca7a8a"), { fullPage: true }],
  ["4-zayavki", day("/requests"), { fullPage: true }],
  ["5-otchet", day("/reports"), { fullPage: true }],
  ["6-dogovor-1440", async (page) => {
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await day("/today")(page);
  }, { fullPage: true }],
];

if (!existsSync(DIST)) throw new Error(`нет сборки ${DIST}`);
mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] });
try {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => console.log("  pageerror:", e.message.slice(0, 160)));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await intercept(page);
  await open(page, LOGIN);
  for (const [name, go, shot = {}] of STAGE === "den" ? DAY : STAGE === "stage8" ? STAGE8 : STAGE === "stage6" ? STAGE6 : STAGE === "stage5v" ? STAGE5V : STAGE === "stage5" ? STAGE5 : STAGE === "stage4" ? STAGE4 : SCREENS) {
    try {
      await go(page);
      const theme = await page.evaluate(() => document.documentElement.dataset.theme ?? "nebo");
      await page.screenshot({ path: join(OUT, `${name}.png`), ...shot });
      console.log("•", name, theme);
    } catch (e) {
      console.log("  ✗", name, e.message.slice(0, 160));
    }
  }
} finally {
  await browser.close();
}
