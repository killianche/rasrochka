import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const D = '/tmp/redesign-out3/towers';
const shots = [['1-today', 'Сегодня'], ['2-applications', 'Заявки'], ['3-clients', 'Клиенты'], ['4-contract', 'Карточка договора'], ['5-more', 'Ещё']];
const html = `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Geologica:wght@400;600&family=Sofia+Sans+Extra+Condensed:wght@800&display=swap" rel="stylesheet">
<style>body{margin:0;width:3960px;background:#E5DBCB;font-family:Geologica;color:#2A241F}
header{padding:56px 60px 36px;display:flex;align-items:baseline;gap:28px}
h1{font:800 96px/1 'Sofia Sans Extra Condensed';margin:0}
header p{font-size:28px;color:#4E453D;margin:0}
.row{display:flex;gap:40px;padding:0 60px 60px;align-items:flex-start}
figure{margin:0;width:732px}figcaption{font-size:26px;font-weight:600;margin:0 0 16px}
img{width:732px;display:block;border-radius:28px;box-shadow:0 20px 50px -24px rgba(60,44,28,.5)}</style></head><body>
<header><h1>Кладка</h1><p>Ингушские башни и горы Джейраха: договор — башня, которая растёт с каждым платежом; день — хребет, где высота пика — деньги.</p></header>
<div class="row">${shots.map(([f, t]) => `<figure><figcaption>${t}</figcaption><img src="file://${D}/${f}.png"></figure>`).join('')}</div></body></html>`;
writeFileSync('/tmp/redesign-tools3/towers/overview.html', html);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 3960, height: 1000 } });
await p.goto('file:///tmp/redesign-tools3/towers/overview.html', { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: '/tmp/redesign-out3/towers-overview.png', fullPage: true });
await b.close();
