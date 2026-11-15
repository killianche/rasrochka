// Рендер PNG (full-page, DPR 2) + автоматические проверки вёрстки. Один браузер.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const OUT = '/tmp/redesign-out5/ledger';
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
let bad = 0;
for (const n of names) {
  await page.goto(`file://${OUT}/${n}.html`);
  await page.evaluate(() => document.fonts.ready);
  const issues = await page.evaluate(() => {
    const out = [], W = 390;
    const desc = (el) => `${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className} «${(el.textContent || '').trim().slice(0, 32)}»`;
    const text = document.body.innerText;
    const fw = text.match(/(кредит|за[её]м|займ|процент|ставк|переплат|(^|[^а-яё])пен[яиюеё]([^а-яё]|$)|%)/i);
    if (fw) out.push('запрещённое: ' + fw[0]);
    if (/…|\.\.\./.test(text)) out.push('многоточие');
    if (document.documentElement.scrollWidth > W) out.push('ширина ' + document.documentElement.scrollWidth);
    // шрифты загружены?
    if (![...document.fonts].some((f) => f.status === 'loaded')) out.push('шрифт Inter не загружен');
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      if (r.right > W + 0.5 || r.left < -0.5) out.push(`за 390: ${desc(el)}`);
      if (cs.textOverflow === 'ellipsis') out.push('ellipsis: ' + desc(el));
      if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible') out.push('обрезка: ' + desc(el));
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (own && parseFloat(cs.fontSize) < 12) out.push(`шрифт ${cs.fontSize}: ${desc(el)}`);
      const card = el.parentElement?.closest('.card');
      if (card) {
        const c = card.getBoundingClientRect();
        if (r.right > c.right + 0.5 || r.left < c.left - 0.5 || r.bottom > c.bottom + 0.5 || r.top < c.top - 0.5) out.push('за карточку: ' + desc(el));
      }
      // текст в строке внутри flex не налезает на соседа
    }
    for (const el of document.querySelectorAll('.num, .amt, .pill, .btn, .delta, .link')) {
      const tops = new Set([...el.getClientRects()].map((x) => Math.round(x.top)));
      const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.45;
      if (tops.size > 1 || el.getBoundingClientRect().height > Math.max(lh * 1.5, 44)) out.push('перенос: ' + desc(el));
    }
    // любые текстовые узлы с суммой ₽ — одна строка
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode;
      if (!/\d\s?₽|₽/.test(t.textContent)) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      const tops = new Set([...rg.getClientRects()].map((x) => Math.round(x.top)));
      if (tops.size > 1) out.push('сумма переносится: ' + t.textContent.trim().slice(0, 30));
    }
    // соседи в строке не пересекаются (.tr .main и .end)
    for (const tr of document.querySelectorAll('.tr, .between')) {
      const kids = [...tr.children].map((k) => k.getBoundingClientRect()).filter((r) => r.width);
      for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 0.5 && kids[i].top < kids[i - 1].bottom - 1 && kids[i - 1].top < kids[i].bottom - 1) out.push('наложение в строке: ' + desc(tr));
    }
    // SVG-текст ≥ 12px
    for (const t of document.querySelectorAll('svg text')) if (parseFloat(getComputedStyle(t).fontSize) < 12) out.push('svg-шрифт мелкий');
    return [...new Set(out)];
  });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  console.log(`${n}: высота ${h}px, замечаний ${issues.length}`);
  issues.slice(0, 25).forEach((i) => console.log('   - ' + i));
  bad += issues.length;
}
await browser.close();
console.log(bad ? `ВСЕГО ЗАМЕЧАНИЙ: ${bad}` : 'ВСЕ ПРОВЕРКИ ЧИСТЫЕ');
