// Съёмка экранов «Глиф» + проверка вылезания/обрезки/мелкого шрифта. Один браузер за раз.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out4/glyph';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const only = process.argv[2];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
let problems = 0;
for (const n of names) {
  if (only && only !== 'all' && only !== n) continue;
  await page.goto(`file://${DIR}/${n}.html`, { waitUntil: 'load' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  // анимации — в кадр «горит»
  await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: h });
  await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
  const issues = await page.evaluate(() => {
    const out = [];
    const W = document.documentElement.clientWidth;
    const fontsOk = ['Doto', 'Inter Tight', 'JetBrains Mono'].map((f) => `${f}:${document.fonts.check(`16px "${f}"`)}`);
    const label = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} «${(el.textContent || '').trim().slice(0, 40)}»`;
    for (const el of document.body.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > W + 0.5 || r.left < -0.5) out.push(`за краем: ${label(el)} [${r.left.toFixed(0)}..${r.right.toFixed(0)}]`);
      if (cs.overflow !== 'visible' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) && el.tagName !== 'svg')
        out.push(`обрезано: ${label(el)} ${el.scrollWidth}/${el.clientWidth}`);
      const par = el.parentElement;
      if (par && par !== document.body && cs.position !== 'absolute' && cs.position !== 'fixed' && !el.closest('.dock')) {
        const pr = par.getBoundingClientRect(), pcs = getComputedStyle(par);
        const inR = pr.right - parseFloat(pcs.borderRightWidth) - parseFloat(pcs.paddingRight), inL = pr.left + parseFloat(pcs.borderLeftWidth) + parseFloat(pcs.paddingLeft);
        if (r.right > inR + 1 || r.left < inL - 1) out.push(`вылезает из родителя: ${label(el)} в ${label(par).slice(0, 50)} (${Math.max(r.right - inR, inL - r.left).toFixed(0)}px)`);
      }
      const hasText = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (hasText && parseFloat(cs.fontSize) < 12) out.push(`мелко ${cs.fontSize}: ${label(el)}`);
      if (hasText && el.scrollWidth > el.clientWidth + 1 && cs.display !== 'inline') out.push(`текст шире блока: ${label(el)} ${el.scrollWidth}/${el.clientWidth}`);
    }
    for (const el of document.querySelectorAll('.n, .big')) {
      const rects = [...el.getClientRects()];
      const tops = new Set(rects.map((x) => Math.round(x.top)));
      if (el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 1.9) out.push(`сумма в 2 строки: ${label(el)}`);
      if (tops.size > 1) out.push(`сумма перенесена: ${label(el)}`);
    }
    return { fontsOk, out };
  });
  console.log(n, h + 'px', issues.fontsOk.join(' '));
  for (const i of issues.out) console.log('  !', i);
  problems += issues.out.length;
  await page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });
}
if (!only || only === 'all') {
  const ov = await browser.newContext({ viewport: { width: 3896, height: 1000 }, deviceScaleFactor: 1 });
  const p2 = await ov.newPage();
  await p2.goto('file:///tmp/redesign-tools4/glyph/overview.html', { waitUntil: 'load' });
  await p2.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p2.screenshot({ path: '/tmp/redesign-out4/glyph-overview.png', fullPage: true });
}
await browser.close();
console.log('problems:', problems);
