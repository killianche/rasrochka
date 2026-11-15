// Снимает экраны в PNG (390×844, ×2, во всю высоту) и склеивает обзор.
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const path = require('path');
const fs = require('fs');

const OUT = '/tmp/redesign-out2/chat';
const only = process.argv[2];
const names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'].filter((n) => !only || n.startsWith(only));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const n of names) {
    const f = path.join(OUT, n + '.html');
    if (!fs.existsSync(f)) continue;
    await page.goto('file://' + f, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // поиск переполнений: текст шире своего блока
    const over = await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible' && e.children.length === 0)
      .map((e) => e.className + ': ' + e.textContent.trim().slice(0, 40)));
    if (over.length) console.log(n, 'переполнение:', over);
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 390, height: Math.max(844, H) });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    console.log('png', n);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  if (false) {
    const imgs = names.map((n) => 'file://' + path.join(OUT, n + '.png'));
    const html = `<body style="margin:0;background:#D9D3C6;display:flex;gap:40px;padding:60px;align-items:flex-start;width:max-content">${imgs.map((s) => `<img src="${s}" style="width:390px;border-radius:28px;box-shadow:0 8px 30px rgba(0,0,0,.15)">`).join('')}</body>`;
    const p2 = await browser.newPage({ viewport: { width: 2230, height: 800 }, deviceScaleFactor: 1.75 });
    await p2.setContent(html);
    await p2.waitForTimeout(500);
    await p2.screenshot({ path: '/tmp/redesign-out2/chat-overview.png', fullPage: true });
    console.log('overview ok');
  }
  await browser.close();
})();
