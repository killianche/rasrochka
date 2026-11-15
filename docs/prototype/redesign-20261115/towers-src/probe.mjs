import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/root/projects/madinah/madinah-online-platform/node_modules/playwright-core');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('file:///tmp/redesign-out3/towers/3-clients.html', { waitUntil: 'networkidle' });
console.log(await p.evaluate(() => [...document.querySelectorAll('.seg a')].map(a => Math.round(a.getBoundingClientRect().right)).join(',') + ' sw=' + document.querySelector('.seg').scrollWidth));
await b.close();
