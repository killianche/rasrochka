// Overview: five screens in a row under the style name.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');

const DIR = '/tmp/redesign-out4/glass';
const HERE = '/tmp/redesign-tools4/glass';
const font = (f) => `url(data:font/woff2;base64,${fs.readFileSync(`${HERE}/fonts/${f}`).toString('base64')})`;
const shots = [['1-today', 'Сегодня'], ['2-applications', 'Заявки'], ['3-clients', 'Клиенты'], ['4-contract', 'Договор'], ['5-more', 'Ещё']];
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
@font-face{font-family:Onest;font-weight:100 900;src:${font('onest-cyrillic-wght-normal.woff2')};unicode-range:U+0400-045F}
@font-face{font-family:Onest;font-weight:100 900;src:${font('onest-latin-wght-normal.woff2')};unicode-range:U+0000-00FF,U+2000-206F}
body{margin:0;font-family:Onest;color:#0C2236;background:radial-gradient(60% 50% at 15% 0%,#CFE8FF,transparent 70%),radial-gradient(50% 40% at 90% 10%,#D6F1FA,transparent 70%),#EEF5FC}
header{padding:56px 64px 36px}
h1{margin:0;font-size:64px;font-weight:700;letter-spacing:-.03em;line-height:1}
h1 span{color:#1570A8}
p{margin:14px 0 0;font-size:24px;color:#2E4862;max-width:1500px;line-height:1.35}
.row{display:flex;gap:40px;padding:0 64px 64px;align-items:flex-start}
figure{margin:0;width:390px}
figcaption{font-size:20px;font-weight:600;margin:0 0 12px 6px;color:#2E4862}
img{width:390px;display:block;border-radius:34px;box-shadow:0 30px 60px -30px rgba(15,70,130,.45),0 0 0 1px rgba(255,255,255,.8)}
</style></head><body>
<header><h1>Капля <span>· Liquid Glass</span></h1>
<p>Деньги — вода. «Сегодня» — стеклянный сосуд, налитый до плана. Следующий платёж — капля в Dynamic Island: она висит над любым экраном, меняется по месту и раскрывается в «Принять».</p></header>
<div class="row">${shots.map(([f, c]) => `<figure><figcaption>${c}</figcaption><img src="file://${DIR}/${f}.png"></figure>`).join('')}</div>
</body></html>`;
fs.writeFileSync(`${HERE}/overview.html`, html);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 2238, height: 1000 }, deviceScaleFactor: 1 });
await p.goto(`file://${HERE}/overview.html`);
await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
await p.screenshot({ path: '/tmp/redesign-out4/glass-overview.png', fullPage: true });
await b.close();
console.log('overview ok');
