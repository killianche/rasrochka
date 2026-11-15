// Съёмка экранов «Префикс» + проверка обрезки/вылезания + обзор. Один браузер.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out4/cmdk';
const T = '/tmp/redesign-tools4/cmdk';
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
const only = process.argv[2];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const n of names) {
  if (only && only !== 'all' && !n.startsWith(only)) continue;
  await page.goto(`file://${DIR}/${n}.html`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 390, height: Math.max(844, h) });
  const issues = await page.evaluate(() => {
    const out = [];
    const fontsOk = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
    if (!fontsOk.some((f) => f.includes('Geist'))) out.push('FONT: Geist не загружен');
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg')) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (own && parseFloat(cs.fontSize) < 12) out.push(`SMALL ${cs.fontSize}: ${el.textContent.trim().slice(0, 40)}`);
      if (r.right > 390.5 || r.left < -0.5) out.push(`OUT ${Math.round(r.left)}..${Math.round(r.right)}: <${el.tagName.toLowerCase()} class="${el.className}"> ${el.textContent.trim().slice(0, 40)}`);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible' && el.textContent.trim())
        out.push(`CLIP ${el.scrollWidth}>${el.clientWidth}: <${el.tagName.toLowerCase()} class="${el.className}"> ${el.textContent.trim().slice(0, 50)}`);
      if (own && /\d/.test(el.textContent) && el.getClientRects().length > 1 && /₽/.test(el.textContent) && cs.whiteSpace !== 'nowrap' && el.textContent.length < 14)
        out.push(`WRAP: ${el.textContent.trim()}`);
    }
    return out;
  });
  console.log(`== ${n} (${h}px)`); issues.forEach((i) => console.log('  ' + i));
  await page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });
}
if (!only || only === 'all') {
  const imgs = names.map((n) => `<figure><img src="file://${DIR}/${n}.png"><figcaption>${{ '1-today': 'Сегодня', '2-applications': 'Заявки', '3-clients': 'Клиенты', '4-contract': 'Договор', '5-more': 'Ещё · палитра' }[n]}</figcaption></figure>`).join('');
  const fontCss = fs.readFileSync(`${T}/fonts-local.css`, 'utf8').replace(/url\(fonts\//g, `url(file://${T}/fonts/`);
  fs.writeFileSync(`${T}/overview.html`, `<html><head><style>${fontCss}
body{margin:0;background:#F3F5F8;font-family:Geist,sans-serif;color:#121B25}
.top{padding:56px 60px 8px;display:flex;align-items:baseline;gap:28px}
h1{font-size:64px;font-weight:600;letter-spacing:-.03em;margin:0}
h1 span{font-family:'Geist Mono';color:#1570A8;font-weight:500}
p{font-size:24px;color:#5F6B7A;margin:0}
.row{display:flex;gap:40px;padding:40px 60px 60px;align-items:flex-start}
figure{margin:0;width:390px}
img{width:390px;display:block;border-radius:22px;border:1px solid #D6DDE6;box-shadow:0 20px 40px -20px rgba(18,27,37,.25)}
figcaption{font-size:20px;font-weight:500;margin-top:16px;color:#3F4B59}
</style></head><body><div class="top"><h1><span>/</span>Префикс</h1><p>одна строка вместо меню: / разделы · @ люди · # договоры · ₽ деньги</p></div><div class="row">${imgs}</div></body></html>`);
  const ov = await browser.newContext({ viewport: { width: 2330, height: 1000 }, deviceScaleFactor: 1.5 });
  const p2 = await ov.newPage();
  await p2.goto(`file://${T}/overview.html`);
  await p2.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p2.screenshot({ path: '/tmp/redesign-out4/cmdk-overview.png', fullPage: true });
}
await browser.close();
console.log('ok');
