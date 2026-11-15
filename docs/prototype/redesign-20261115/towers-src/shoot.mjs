import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out3/towers';
const files = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const f of files) {
  await page.goto(`file://${DIR}/${f}.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > 391 || r.left < -1) && !el.closest('svg')) bad.push(el.className || el.tagName);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'hidden' && el.textContent.trim()) bad.push('clip:' + (el.className || el.tagName));
    }
    return [...new Set(bad)].slice(0, 10);
  });
  const fonts = await page.evaluate(() => [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family + x.weight).join(','));
  // grow the viewport to the full document so sticky bars settle at the end, then capture
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: h });
  await page.screenshot({ path: `${DIR}/${f}.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  console.log(f, 'overflow:', JSON.stringify(overflow), 'fonts:', fonts.slice(0, 120));
}
await browser.close();
