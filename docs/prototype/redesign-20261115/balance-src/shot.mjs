// Съёмка экранов «Баланс» + проверка: вылезание, обрезка, многоточия, перенос сумм, шрифт ≥12, запрещённые слова. Один браузер.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const DIR = '/tmp/redesign-out5/balance';
const T = '/tmp/redesign-tools5/balance';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const only = process.argv[2];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const n of names) {
  if (only && only !== 'all' && !n.startsWith(only)) continue;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`file://${DIR}/${n}.html`);
  await page.evaluate(() => document.fonts.ready);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: Math.max(844, h) });
  const issues = await page.evaluate(() => {
    const out = [];
    if (![...document.fonts].some((f) => f.status === 'loaded' && f.family.includes('Inter'))) out.push('FONT: Inter не загружен');
    const txt = document.body.innerText;
    const bad = txt.match(/кредит|за[её]м|процент|ставк|переплат|пен[яиюей]\b/gi); if (bad) out.push('WORDS: ' + bad.join(','));
    if (/…|\.\.\./.test(txt)) out.push('ELLIPSIS в тексте');
    if (document.documentElement.scrollWidth > 390) out.push('HSCROLL ' + document.documentElement.scrollWidth);
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg')) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      const t = el.textContent.trim().slice(0, 40);
      if (own && parseFloat(cs.fontSize) < 12) out.push(`SMALL ${cs.fontSize}: ${t}`);
      if (el.matches('.rm b, .rm > span') && el.getClientRects().length && r.height > parseFloat(cs.lineHeight) * 1.5) out.push(`LINES2: ${t}`);
      if (cs.textOverflow === 'ellipsis') out.push(`ELL: ${t}`);
      if (r.right > 390.5 || r.left < -0.5) out.push(`OUT ${Math.round(r.left)}..${Math.round(r.right)}: ${el.tagName} .${el.className} ${t}`);
      if (own && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(`CLIP ${el.scrollWidth}>${el.clientWidth}: .${el.className} ${t}`);
      // выход за родительскую карточку
      const card = el.parentElement?.closest('.card,.alert,.q');
      if (card && own) { const c = card.getBoundingClientRect(); if (r.right > c.right + .5 || r.left < c.left - .5) out.push(`CARD-OUT: ${t}`); }
      if (own && /₽/.test(el.textContent) && el.textContent.length < 22) {
        const range = document.createRange(); range.selectNodeContents(el);
        const tops = [...range.getClientRects()].map((q) => q.top); const fs0 = parseFloat(cs.fontSize);
        if (tops.length && Math.max(...tops) - Math.min(...tops) > fs0 * 0.8) out.push(`WRAP: ${t}`);
      }
    }
    return out;
  });
  console.log(`== ${n} (${h}px)`); issues.forEach((i) => console.log('  ' + i));
  await page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });
}
if (!only || only === 'all') {
  const cap = { '1-today': 'Сегодня', '2-applications': 'Заявки', '3-clients': 'Клиенты', '4-contract': 'Договор Т-000017', '5-more': 'Ещё' };
  const imgs = names.map((n) => `<figure><img src="file://${DIR}/${n}.png"><figcaption>${cap[n]}</figcaption></figure>`).join('');
  const font = fs.readFileSync(`${DIR}/1-today.html`, 'utf8').match(/@font-face[^}]+}/g).join('\n');
  fs.writeFileSync(`${T}/overview.html`, `<html><head><meta charset="utf-8"><style>${font}
body{margin:0;background:#F1EFEA;font-family:Inter,sans-serif;color:#1D1C1A}
.top{padding:60px 64px 8px;display:flex;align-items:baseline;gap:28px}
h1{font-size:64px;font-weight:300;letter-spacing:-.035em;margin:0}
h1 b{font-weight:300;color:#1570A8}
p{font-size:24px;color:#6C6861;margin:0}
.row{display:flex;gap:40px;padding:40px 64px 64px;align-items:flex-start}
figure{margin:0;width:390px}
img{width:390px;display:block;border-radius:24px;border:1px solid #DEDBD4}
figcaption{font-size:20px;font-weight:500;margin-top:16px;color:#55524C}
</style></head><body><div class="top"><h1>Баланс<b>.</b></h1><p>спокойный частный банкинг: крупный остаток, линия поступлений, выписка вместо карточек</p></div><div class="row">${imgs}</div></body></html>`);
  const ov = await browser.newContext({ viewport: { width: 2238, height: 1000 }, deviceScaleFactor: 1.5 });
  const p2 = await ov.newPage();
  await p2.goto(`file://${T}/overview.html`);
  await p2.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p2.screenshot({ path: '/tmp/redesign-out5/balance-overview.png', fullPage: true });
}
await browser.close();
console.log('ok');
