// Screenshots each screen + builds overview
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const fs = require('fs');
const OUT = '/tmp/redesign-out2/poster';
const files = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const f of files) {
    await page.goto('file://' + OUT + '/' + f + '.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // report horizontal overflow
    const over = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('body *').forEach((el) => {
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible' && el.clientWidth > 0) bad.push(el.className || el.tagName);
        const r = el.getBoundingClientRect();
        if (r.right > 391) bad.push('OUT:' + (el.className || el.tagName));
      });
      return [...new Set(bad)].slice(0, 12);
    });
    const fontsOk = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + f.weight));
    console.log(f, 'overflow:', over.join(' | ') || 'none', '| fonts:', [...new Set(fontsOk)].length);
    // grow the viewport to the full document so sticky bars land at the real bottom
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 390, height: Math.max(844, h) });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/${f}.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await browser.close();
})();
