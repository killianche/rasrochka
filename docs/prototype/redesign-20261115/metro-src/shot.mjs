import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out3/metro';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const n of names) {
  await page.goto(`file://${DIR}/${n}.html`, { waitUntil: 'networkidle' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: h });
  await page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });
}
// overview: five screens in a row, <= 4000px wide
const imgs = names.map((n) => `<figure><img src="file://${DIR}/${n}.png"><figcaption>${n.replace(/^\d-/, '')}</figcaption></figure>`).join('');
const ov = await browser.newContext({ viewport: { width: 3880, height: 1000 }, deviceScaleFactor: 1 });
const p2 = await ov.newPage();
const fs = await import('node:fs');
fs.writeFileSync('/tmp/redesign-tools3/metro/overview.html', `<html><body style="margin:0;background:#1d1e20;font-family:sans-serif"><div style="display:flex;gap:40px;padding:40px;align-items:flex-start">${imgs.replace(/<figcaption>.*?<\/figcaption>/g, '')}</div>
<style>figure{margin:0;width:720px}img{width:720px;display:block;border-radius:24px}</style></body></html>`);
await p2.goto('file:///tmp/redesign-tools3/metro/overview.html');
await p2.waitForLoadState('networkidle');
await p2.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
await p2.screenshot({ path: '/tmp/redesign-out3/metro-overview.png', fullPage: true });
await browser.close();
console.log('ok');
