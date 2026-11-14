// Синтетический разворот паспорта → PNG (для проверки распознавания, D-136).
//   node apps/web/scripts/passport-sample/render.mjs /tmp/passport-sample.png [query]
// Нужны playwright-core и chrome-headless-shell (пути — PLAYWRIGHT_CORE и
// CHROME_PATH; по умолчанию — как на сервере разработки).
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const out = process.argv[2] ?? "/tmp/passport-sample.png";
const query = process.argv[3] ?? "";
const core =
  process.env.PLAYWRIGHT_CORE ??
  "/root/projects/madinah-online-platform/node_modules/playwright-core/index.js";
const shells = "/root/.cache/ms-playwright/chromium_headless_shell-1248";
const chrome =
  process.env.CHROME_PATH ??
  (existsSync(shells)
    ? readdirSync(shells)
        .map((d) => join(shells, d, "chrome-headless-shell"))
        .find((p) => existsSync(p))
    : undefined);

const { default: pw } = await import(pathToFileURL(core).href);
const browser = await pw.chromium.launch({ executablePath: chrome });
try {
  const page = await browser.newPage({ viewport: { width: 980, height: 1362 } });
  const html = join(dirname(fileURLToPath(import.meta.url)), "sample.html");
  await page.goto(`${pathToFileURL(html).href}${query ? `?${query}` : ""}`);
  await page.screenshot({ path: out, fullPage: true });
  console.log(`образец: ${out}`);
} finally {
  await browser.close();
}
