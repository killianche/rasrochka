// Screenshots each screen (390x844 @2x, full page) and composes the overview.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/smes';
const SRC = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/smes-src';
const names = ['1-today', '2-people', '2-people-late', '3-person', '4-person-calm', '5-application', '6-report'];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const heights = {};
for (const n of names) {
  await page.goto(`file://${OUT}/${n}.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // In a full-page capture a sticky dock would float mid-page; pin it to the end of the content instead.
  await page.addStyleTag({ content: '.dockwrap{position:relative;bottom:auto}' });
  heights[n] = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
}
console.log(heights);

// Overview: 7 screens in a row, total width <= 4000 px.
const colW = 520, gap = 40, pad = 60;
const total = pad * 2 + colW * names.length + gap * (names.length - 1); // 4000
const imgs = names.map((n) => `<img src="file://${OUT}/${n}.png" style="width:${colW}px;border-radius:28px;display:block;box-shadow:0 30px 60px -30px rgba(0,0,0,.9)">`).join('');
const html = `<!doctype html><html><body style="margin:0;background:#050506;width:${total}px">
<div style="display:flex;gap:${gap}px;align-items:flex-start;padding:${pad}px">${imgs}</div></body></html>`;
const ov = await browser.newPage({ viewport: { width: total, height: 1000 }, deviceScaleFactor: 1 });
// file:// images only load from a file:// page, so write the overview page to disk first.
const { writeFileSync } = await import('node:fs');
writeFileSync(`${SRC}/overview.html`, html);
await ov.goto(`file://${SRC}/overview.html`, { waitUntil: 'load' });
await ov.screenshot({ path: `${OUT}/../smes-overview.png`, fullPage: true });
await browser.close();
console.log('overview width', total);
