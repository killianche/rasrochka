// Снимки макета «Товары»: node docs/shots/catalog-storyboard/shots.mjs http://127.0.0.1:8765
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const puppeteer = require("/usr/local/lib/node_modules/puppeteer-core");
const BASE = process.argv[2] ?? "http://127.0.0.1:8765";
const OUT = new URL(".", import.meta.url).pathname;
const ALL = ["1440-light", "1440-dark", "390-light", "390-dark"];
const L = ["1440-light"];
const list = [
  ["01-terms", "terms.html", ALL], ["01b-terms-edit", "terms-edit.html", ALL], ["01c-terms-loading", "terms.html?state=loading", L], ["01d-terms-error", "terms.html?state=error", L],
  ["02-products-empty", "products.html?state=empty", ALL],
  ["03-products", "products.html", ALL], ["03b-products-select", "products.html?state=select", ["1440-light", "1440-dark", "390-light"]], ["03c-products-inline-price", "products.html?state=edit", ["1440-light", "390-light"]],
  ["03d-products-bulk-price", "products.html?state=bulkprice", ["1440-light", "390-dark"]], ["03e-products-loading", "products.html?state=loading", L], ["03f-products-error", "products.html?state=error", ["1440-light", "390-dark"]], ["03g-products-offline", "products.html?state=offline", L], ["03h-products-nores", "products.html?state=nores", L],
  ["04-product", "product.html", ALL], ["04b-product-save-error", "product.html?state=error", ["1440-light", "390-dark"]],
  ["05a-import-file", "import.html", ALL], ["05b-import-columns", "import.html?step=2", ["1440-light", "390-light"]], ["05c-import-check", "import.html?step=3", ALL], ["05d-import-progress", "import.html?step=4", ["1440-light", "390-dark"]], ["05e-import-done", "import.html?step=5", ["1440-light", "1440-dark", "390-light"]], ["05f-import-bad-file", "import.html?step=6", L],
  ["06-calculator", "calculator.html", ALL], ["06b-calculator-client", "calculator.html?state=client", ["1440-light", "1440-dark"]],
  ["07-storefront", "storefront.html", ["390-light", "390-dark"]],
];
const browser = await puppeteer.launch({ executablePath: "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome", args: ["--no-sandbox", "--lang=ru-RU"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
const problems = [];
for (const [name, url, variants] of list) for (const v of variants) {
  const [w, theme] = v.split("-");
  await page.setViewport({ width: Number(w), height: w === "390" ? 844 : 900, deviceScaleFactor: w === "390" ? 2 : 1 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
  await page.goto(`${BASE}/${url}`, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 0) problems.push(`${name}-${v}: горизонтальная прокрутка ${over}px`);
  const fixed = url.includes("bulkprice") || url.includes("client");
  // Снимок во всю высоту: липкие панели — в конце страницы, как после прокрутки вниз.
  if (!fixed) await page.addStyleTag({ content: '.bulkbar{position:static!important}[style*="position:fixed"]{position:static!important}' });
  await page.screenshot({ path: `${OUT}${name}-${v}.png`, fullPage: !fixed });
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "горизонтальной прокрутки нет ни на одном снимке");
