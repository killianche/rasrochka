// Рендер PNG (full-page, DPR 2) и проверки вёрстки. Один браузер на все экраны.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const OUT = '/tmp/redesign-out5/bizbank';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
let total = 0;
for (const n of names) {
  await page.goto(`file://${OUT}/${n}.html`);
  await page.evaluate(() => document.fonts.ready);
  const issues = await page.evaluate(() => {
    const out = [];
    const W = 390;
    const forbidden = /(кредит|за[её]м|процент|ставк|переплат|\bпен[яиюеё]\b)/i;
    const text = document.body.innerText;
    const fm = text.match(forbidden);
    if (fm) out.push(`запрещённое слово: ${fm[0]}`);
    if (/…|\.\.\./.test(text)) out.push('многоточие в тексте');
    if (document.documentElement.scrollWidth > W) out.push(`ширина страницы ${document.documentElement.scrollWidth}`);
    const desc = (el) => `${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className} «${(el.textContent || '').trim().slice(0, 30)}»`;
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > W + 0.5 || r.left < -0.5) out.push(`за 390: ${desc(el)} ${Math.round(r.left)}–${Math.round(r.right)}`);
      if (cs.textOverflow === 'ellipsis') out.push(`ellipsis: ${desc(el)}`);
      // обрезка: содержимое шире или выше блока
      if (el.children.length === 0 && el.textContent.trim() && (el.scrollWidth > el.clientWidth + 1) && cs.overflow !== 'visible')
        out.push(`обрезка: ${desc(el)}`);
      // шрифт
      const hasText = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (hasText && parseFloat(cs.fontSize) < 12) out.push(`шрифт ${cs.fontSize}: ${desc(el)}`);
      // выход за карточку
      const card = el.closest('.card');
      if (card && card !== el) {
        const c = card.getBoundingClientRect();
        if (r.right > c.right + 0.5 || r.left < c.left - 0.5 || r.bottom > c.bottom + 0.5 || r.top < c.top - 0.5)
          out.push(`за карточку: ${desc(el)}`);
      }
    }
    // суммы и элементы .num не переносятся: одна строка
    for (const el of document.querySelectorAll('.num, .amt, .chip, .bv, .btn')) {
      const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.4;
      const rects = el.getClientRects();
      const tops = new Set([...rects].map((x) => Math.round(x.top)));
      if (tops.size > 1 || el.getBoundingClientRect().height > lh * 1.6 + 20) out.push(`перенос: ${desc(el)}`);
    }
    // текст в одном узле, перенесённый внутри суммы ₽
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (!/\d[\d  ]* ?₽/.test(t.textContent)) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const tops = new Set([...range.getClientRects()].map((x) => Math.round(x.top)));
      if (tops.size > 1) out.push(`перенос суммы: «${t.textContent.trim().slice(0, 40)}»`);
    }
    return out;
  });
  total += issues.length;
  console.log(`${n}: ${issues.length ? issues.join('\n  ') : 'ok'}`);
  await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
}
await browser.close();
console.log(total ? `ПРОБЛЕМ: ${total}` : 'ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ');
