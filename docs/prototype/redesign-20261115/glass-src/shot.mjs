// Screenshots + automated checks for the «Капля» screens. One browser at a time.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out4/glass';
const TOOLS = '/tmp/redesign-tools4/glass';
const only = process.argv[2];
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'].filter((n) => !only || n.startsWith(only));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const report = [];

for (const n of names) {
  await page.goto(`file://${DIR}/${n}.html`, { waitUntil: 'load' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const h = await page.evaluate(() => Math.max(844, document.documentElement.scrollHeight));
  await page.setViewportSize({ width: 390, height: h });
  await page.waitForTimeout(150);
  const shot = await page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

  // geometry + type checks
  const geo = await page.evaluate(() => {
    const out = [];
    const fontOk = document.fonts.check('16px Onest');
    if (!fontOk) out.push('font Onest not loaded');
    for (const el of document.querySelectorAll('main *, .island *, .dock *')) {
      if (el.closest('svg')) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const hasText = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (r.right > 390.5 || r.left < -0.5) out.push(`out of 390: ${el.className || el.tagName} "${el.textContent.trim().slice(0, 30)}" [${r.left.toFixed(0)}..${r.right.toFixed(0)}]`);
      if (hasText && parseFloat(cs.fontSize) < 12) out.push(`font<12: "${el.textContent.trim().slice(0, 30)}" ${cs.fontSize}`);
      if (hasText && el.scrollWidth > el.clientWidth + 1 && cs.display !== 'inline') out.push(`clipped/overflow: "${el.textContent.trim().slice(0, 40)}" ${el.scrollWidth}>${el.clientWidth}`);
      const box = el.parentElement && el.parentElement.closest('.glass, .liquid, .island');
      if (box && box !== el) { const b = box.getBoundingClientRect(); if (r.right > b.right + 1 || r.left < b.left - 1 || (r.bottom > b.bottom + 1 && getComputedStyle(box).overflow !== 'hidden')) out.push(`sticks out of card: ${el.className || el.tagName} "${el.textContent.trim().slice(0, 30)}"`); }
      if (cs.textOverflow === 'ellipsis') out.push(`ellipsis: "${el.textContent.trim().slice(0, 30)}"`);
    }
    for (const el of document.querySelectorAll('.num')) {
      if (el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 1.7) out.push(`amount wraps: "${el.textContent}"`);
    }
    // text overlapping a sibling text box (cheap collision test)
    const leaves = [...document.querySelectorAll('main *, .island *')].filter((e) => !e.closest('svg') && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()));
    const boxes = leaves.map((e) => { const rg = document.createRange(); rg.selectNodeContents(e); return [e, rg.getBoundingClientRect()]; });
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, ra] = boxes[i]; const [b, rb] = boxes[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ox > 2 && oy > 2) out.push(`text overlap: "${a.textContent.trim().slice(0, 20)}" × "${b.textContent.trim().slice(0, 20)}"`);
    }
    return out;
  });

  // contrast: re-render with text hidden, sample background under each text run
  const runs = await page.evaluate(() => {
    const res = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = walker.nextNode())) {
      if (!t.textContent.trim()) continue;
      const el = t.parentElement;
      if (el.closest('svg, style, title, .scene')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      const r = rg.getBoundingClientRect();
      if (!r.width) continue;
      res.push({ text: t.textContent.trim().slice(0, 28), color: cs.color, size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight), x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return res;
  });
  await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}' });
  await page.waitForTimeout(100);
  const bgShot = await page.screenshot({ fullPage: true });
  // backdrop proof: same page without backdrop-filter
  await page.addStyleTag({ content: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' });
  await page.waitForTimeout(100);
  const flatShot = await page.screenshot({ fullPage: true });
  const dockBox = await page.evaluate(() => { const r = document.querySelector('.tabs').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });

  const analysis = await page.evaluate(async ({ bg, flat, runs, dockBox }) => {
    const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
    const toCtx = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x; };
    const A = toCtx(await load(bg)), B = toCtx(await load(flat));
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const out = [];
    for (const r of runs) {
      const d = A.getImageData(Math.round(r.x * 2), Math.round(r.y * 2), Math.max(1, Math.round(r.w * 2)), Math.max(1, Math.round(r.h * 2))).data;
      const m = r.color.match(/[\d.]+/g).map(Number);
      let worst = 99;
      // sample columns of background; check the worst (lightest/darkest-relative) region
      const step = 4 * 7;
      const cols = [];
      for (let i = 0; i < d.length; i += step) cols.push([d[i], d[i + 1], d[i + 2]]);
      const chunk = Math.max(1, Math.floor(cols.length / 6));
      for (let k = 0; k < cols.length; k += chunk) {
        const part = cols.slice(k, k + chunk);
        const avg = [0, 1, 2].map((c) => part.reduce((s, p) => s + p[c], 0) / part.length);
        const a = m[3] ?? 1;
        const fg = [0, 1, 2].map((c) => m[c] * a + avg[c] * (1 - a));
        const L1 = lum(fg), L2 = lum(avg);
        const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        worst = Math.min(worst, cr);
      }
      const large = r.size >= 24 || (r.size >= 18.66 && r.weight >= 700);
      const need = large ? 3 : 4.5;
      if (worst < need) out.push(`contrast ${worst.toFixed(2)} < ${need}: "${r.text}" ${r.size}px ${r.color}`);
    }
    // backdrop-filter rendered? compare dock region
    const a = A.getImageData(dockBox.x * 2, dockBox.y * 2, dockBox.w * 2, dockBox.h * 2).data;
    const b = B.getImageData(dockBox.x * 2, dockBox.y * 2, dockBox.w * 2, dockBox.h * 2).data;
    let diff = 0; for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    out.push(`backdrop diff in dock: mean ${(diff / (a.length / 4)).toFixed(2)} per px`);
    return out;
  }, { bg: 'data:image/png;base64,' + bgShot.toString('base64'), flat: 'data:image/png;base64,' + flatShot.toString('base64'), runs, dockBox });

  report.push(`== ${n} (h=${h})`, ...geo, ...analysis);
}
await browser.close();
fs.writeFileSync(`${TOOLS}/check-report.txt`, report.join('\n'));
console.log(report.join('\n'));
