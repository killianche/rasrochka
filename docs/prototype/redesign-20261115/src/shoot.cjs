// Usage: node shoot.js <style-dir-name>
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const path = require('path');
const style = process.argv[2];
const dir = path.join('/tmp/redesign-out', style);
const pages = ['1-today', '2-applications', '3-clients', '4-contract', '5-more'];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const p of pages) {
    if (!require('fs').existsSync(path.join(dir, p + '.html'))) continue;
    await page.goto('file://' + path.join(dir, p + '.html'), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.setViewportSize({ width: 390, height: 844 });
    const h = await page.evaluate(() => Math.max(844, document.documentElement.scrollHeight));
    // grow the viewport to the full page so sticky bars sit at the real end of the page
    await page.setViewportSize({ width: 390, height: h });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(dir, p + '.png'), fullPage: true });
    console.log(p, h);
  }
  await browser.close();
})();
