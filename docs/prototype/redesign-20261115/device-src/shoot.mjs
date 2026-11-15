import { createRequire } from 'node:module';
const require = createRequire('/root/projects/madinah/madinah-online-platform/');
const { chromium } = require('playwright-core');
import path from 'node:path';

const OUT = '/tmp/redesign-out3/device';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const heights = [];
for (const n of names) {
  await page.goto('file://' + path.join(OUT, n + '.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  // overflow check: any element whose content is wider than its box
  const issues = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > 390.5 || r.left < -0.5)) out.push('offscreen:' + el.className + ':' + (el.textContent || '').trim().slice(0, 30));
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'hidden') out.push('clip:' + el.className + ':' + (el.textContent || '').trim().slice(0, 30));
    }
    return out.slice(0, 15);
  });
  if (issues.length) console.log(n, issues);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: Math.max(844, h) });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  heights.push(h);
}
console.log('heights', heights);

// overview: 5 screens in a row
const W = 390, gap = 40, pad = 60, scale = 1.75;
const H = Math.max(...heights);
const files = names.map((n) => 'file://' + path.join(OUT, n + '.png'));
const html = `<html><body style="margin:0;background:#c9c3b8;padding:${pad}px;display:flex;gap:${gap}px;align-items:flex-start;font-family:sans-serif">
${files.map((f, i) => `<img src="${f}" style="width:${W}px;border-radius:28px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)">`).join('')}
</body></html>`;
const totalW = pad * 2 + W * 5 + gap * 4;
import('node:fs').then(()=>{});
(await import('node:fs')).writeFileSync('/tmp/redesign-tools3/device/overview.html', html);
// deviceScaleFactor 2 → width totalW*2; keep ≤4000 by using a 1.8 scale context
const ctx2 = await browser.newContext({ viewport: { width: totalW, height: H + pad * 2 }, deviceScaleFactor: scale });
const p2 = await ctx2.newPage();
await p2.goto('file:///tmp/redesign-tools3/device/overview.html', { waitUntil: 'load' });
await p2.waitForTimeout(500);
await p2.screenshot({ path: '/tmp/redesign-out3/device-overview.png', fullPage: true });
console.log('overview width', Math.round(totalW * scale));
await browser.close();
