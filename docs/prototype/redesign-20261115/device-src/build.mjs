// Build script: «Прибор КР-61» — five static screens of the installment-shop cabinet.
import fs from 'node:fs';
import path from 'node:path';

const OUT = '/tmp/redesign-out3/device';
const FONTS = '/tmp/redesign-tools3/device/fonts';
fs.mkdirSync(OUT, { recursive: true });

const b64 = (f) => fs.readFileSync(path.join(FONTS, f)).toString('base64');
const seg7 = b64('DSEG7Classic-Bold.woff2');

/* ---------- helpers ---------- */
const NB = ' ';
const money = (n) => n.toLocaleString('ru-RU').replace(/\s/g, NB);
const rub = (n) => `${money(n)}${NB}₽`;

// seven-segment readout with unlit "8" ghosts behind every digit
function seg(num, { lead = 0 } = {}) {
  const groups = money(num).split(NB);
  const parts = groups.map((g, i) =>
    `<span class="sg${i ? '' : ' first'}"><i aria-hidden="true">${'8'.repeat(g.length)}</i><b>${g}</b></span>`);
  const ghosts = lead ? `<span class="sg ghost-only first" aria-hidden="true"><i>${'8'.repeat(lead)}</i></span>` : '';
  if (lead) parts[0] = parts[0].replace('sg first', 'sg');
  return `<span class="seg" aria-label="${money(num)}">${ghosts}${parts.join('')}</span>`;
}

const I = {
  gauge: '<path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  ruble: '<path d="M7 11h7a4 4 0 0 0 0-8H9v18"/><path d="M6 15h9"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
  badge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M15 9h3M15 13h3"/><path d="M6 16.5c.6-1.4 1.7-2 3-2s2.4.6 3 2"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  register: '<rect x="3" y="11" width="18" height="10" rx="1.5"/><path d="M7 11V5h10v6"/><path d="M10 8h4"/><path d="M7 15h2M11 15h2M15 15h2M7 18h10"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  fileplus: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6M12 12v6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  store: '<path d="M3 9 4.5 4h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>',
  receipt: '<path d="M5 2v20l2.5-1.5L10 22l2-1.5 2 1.5 2.5-1.5L19 22V2l-2.5 1.5L14 2l-2 1.5L10 2 7.5 3.5Z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
};
const ic = (n, s = 22, sw = 1.9) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

/* ---------- shared CSS ---------- */
const CSS = `
@font-face{font-family:'Seg7';src:url(data:font/woff2;base64,${seg7}) format('woff2');font-weight:700;font-display:block}
:root{
  --body:#e7e3db; --body-hi:#f1eee8; --well:#d3cec4; --ink:#1d1c1a; --ink-2:#55514a; --ink-3:#6c675e;
  --anth:#2b2a28; --anth-2:#3a3936; --glass:#08100d;
  --vfd:#86f7d3; --vfd-2:rgba(134,247,211,.74); --vfd-glow:rgba(134,247,211,.5);
  --led:#ff5b3a; --led-glow:rgba(255,80,50,.55);
  --yellow:#f0b21f; --yellow-2:#e2a10e; --orange:#d65116; --green:#3f7652;
  --red:#d8301b; --amber:#f0a21a;
  --r-key:12px; --r-panel:18px;
  --ease:cubic-bezier(.16,1,.3,1);
}
*{box-sizing:border-box}
html{background:#cdc7bc}
body{margin:0;font-family:'Golos Text',system-ui,sans-serif;color:var(--ink);font-size:15px;line-height:1.35;
  -webkit-font-smoothing:antialiased;font-feature-settings:'tnum' 1,'lnum' 1}
::selection{background:var(--yellow);color:var(--ink)}
button{font:inherit;color:inherit;cursor:pointer}
:focus-visible{outline:2px solid var(--orange);outline-offset:3px}
.device{width:390px;min-height:844px;margin:0 auto;display:flex;flex-direction:column;
  background:linear-gradient(180deg,#efece6 0,#e7e3db 220px,#e3dfd6 100%)}
.content{flex:1;padding:6px 14px 28px}

/* top plate */
.top{display:flex;align-items:center;gap:12px;padding:16px 16px 12px}
.top h1{margin:0;font-size:26px;line-height:1.1;font-weight:750;letter-spacing:-.02em}
.top .sub{font-size:14px;color:var(--ink-2);margin-top:3px}
.top .grow{flex:1;min-width:0}
.grille{display:block;flex:none}
.pwr{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ink-2);font-weight:600}

/* lamps */
.lamp{width:10px;height:10px;border-radius:50%;flex:none;display:inline-block;
  background:radial-gradient(circle at 35% 30%,#d9d4cb,#a9a398 60%,#8f897e);
  box-shadow:0 0 0 2px rgba(0,0,0,.07),inset 0 1px 1px rgba(0,0,0,.25)}
.lamp.red{background:radial-gradient(circle at 35% 30%,#ffc2b5,#ec3a22 45%,#9a1a0b);box-shadow:0 0 0 2px rgba(0,0,0,.07),0 0 9px rgba(236,58,34,.6)}
.lamp.amber{background:radial-gradient(circle at 35% 30%,#ffe7a6,#f3a51a 45%,#a96a06);box-shadow:0 0 0 2px rgba(0,0,0,.07),0 0 9px rgba(243,165,26,.55)}
.lamp.green{background:radial-gradient(circle at 35% 30%,#c9ffd9,#3fc46a 45%,#1b7a3a);box-shadow:0 0 0 2px rgba(0,0,0,.07),0 0 8px rgba(63,196,106,.5)}
.lamp.mint{background:radial-gradient(circle at 35% 30%,#e9fff7,#86f7d3 45%,#2a9b7b);box-shadow:0 0 8px var(--vfd-glow)}

/* keys */
.key{display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;
  min-width:44px;height:44px;padding:0 14px;border:0;border-radius:var(--r-key);
  font-size:15px;font-weight:650;letter-spacing:-.005em;white-space:nowrap;
  background:linear-gradient(180deg,#fbfaf7 0,#ebe8e1 100%);color:var(--ink);
  box-shadow:inset 0 1px 0 #fff,inset 0 -2px 3px rgba(60,50,30,.08),0 1px 1px rgba(40,34,24,.28),0 5px 10px -3px rgba(40,34,24,.28);
  transition:transform .12s var(--ease),box-shadow .12s var(--ease)}
.key:active,.key.down{transform:translateY(1.5px);box-shadow:inset 0 1px 3px rgba(40,34,24,.22),0 1px 0 rgba(255,255,255,.6)}
.key.sq{padding:0;width:44px}
.key.dark{background:linear-gradient(180deg,#4a4945 0,#353430 100%);color:#f1ece2;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.12),inset 0 -2px 3px rgba(0,0,0,.25),0 1px 1px rgba(0,0,0,.45),0 5px 10px -3px rgba(0,0,0,.4)}
.key.yellow{background:linear-gradient(180deg,#f7c548 0,#e9a812 100%);color:#2a1d00;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 3px rgba(120,70,0,.18),0 1px 1px rgba(90,55,0,.4),0 5px 10px -3px rgba(90,55,0,.35)}
.key.orange{background:linear-gradient(180deg,#e2622a 0,#cc4911 100%);color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 -2px 3px rgba(90,20,0,.2),0 1px 1px rgba(90,25,0,.45),0 5px 10px -3px rgba(90,25,0,.35)}
.key.green{background:linear-gradient(180deg,#4f8a63 0,#3a6d4c 100%);color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -2px 3px rgba(0,30,10,.2),0 1px 1px rgba(0,40,15,.45),0 5px 10px -3px rgba(0,40,15,.35)}
.key.grey{background:linear-gradient(180deg,#cfcac0 0,#bdb7ac 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -2px 3px rgba(0,0,0,.08),0 1px 1px rgba(40,34,24,.3),0 5px 10px -3px rgba(40,34,24,.28)}
.key.wide{flex:1}
.key.big{height:56px;font-size:17px;border-radius:14px}
.well{padding:5px;border-radius:17px;background:var(--well);
  box-shadow:inset 0 1px 3px rgba(40,34,24,.25),0 1px 0 rgba(255,255,255,.75)}
.well.anth{background:#1c1b1a;box-shadow:inset 0 1px 3px rgba(0,0,0,.6),0 1px 0 rgba(255,255,255,.08)}

/* display (VFD) */
.bezel{background:linear-gradient(180deg,#34332f,#262523);border-radius:20px;padding:9px;
  box-shadow:0 1px 0 rgba(255,255,255,.8),0 10px 24px -12px rgba(30,25,15,.55),inset 0 1px 0 rgba(255,255,255,.1)}
.vfd{position:relative;overflow:hidden;border-radius:12px;padding:14px 16px 14px;color:var(--vfd);
  background:radial-gradient(120% 90% at 50% 0%,#12201b 0,#0a1310 55%,#060b09 100%);
  box-shadow:inset 0 2px 10px rgba(0,0,0,.85),inset 0 0 0 1px rgba(134,247,211,.06)}
.vfd::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
  background:linear-gradient(160deg,rgba(255,255,255,.07) 0,rgba(255,255,255,0) 38%)}
.vlab{font-size:12px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--vfd-2)}
.seg{font-family:'Seg7';font-weight:700;display:inline-flex;align-items:baseline;line-height:1;white-space:nowrap;font-feature-settings:normal}
.sg{position:relative;display:inline-block;margin-left:.24em}
.sg.first{margin-left:0}
.sg i{position:absolute;left:0;top:0;font-style:normal;opacity:.055;text-shadow:none}
.sg b{position:relative;font-weight:700;text-shadow:0 0 10px var(--vfd-glow),0 0 2px var(--vfd-glow)}
.ghost-only i{position:static;opacity:.055}
.cur{font-family:'Golos Text';font-weight:700;margin-left:.22em;text-shadow:0 0 10px var(--vfd-glow)}
.led .sg b,.led .cur{text-shadow:0 0 10px var(--led-glow),0 0 2px var(--led-glow)}
.led{color:var(--led)}

/* panel = moulded plastic tray */
.panel{background:linear-gradient(180deg,#f6f4ef,#efece5);border-radius:var(--r-panel);
  box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(40,34,24,.14),0 10px 22px -14px rgba(40,34,24,.35)}
.sec{margin-top:24px}
.sech{display:flex;align-items:center;gap:10px;margin:0 4px 10px}
.sech h2{margin:0;font-size:19px;font-weight:700;letter-spacing:-.015em;flex:1}
.sech .aside{font-size:14px;color:var(--ink-2);font-weight:600}
.row{display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px;position:relative}
.row + .row::before{content:"";position:absolute;left:14px;right:12px;top:0;height:2px;
  background:linear-gradient(180deg,rgba(40,34,24,.11) 0 1px,rgba(255,255,255,.9) 1px 2px)}
.who{flex:1;min-width:0}
.who .n{font-size:15.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.who .p{font-size:13.5px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.amt{font-size:16.5px;font-weight:750;white-space:nowrap;text-align:right;letter-spacing:-.01em}
.amt small{display:block;font-size:12.5px;font-weight:550;color:var(--ink-2);letter-spacing:0;margin-top:2px}
.red-t{color:#b5260f}

/* drum counter (Oka register) */
.drum{display:inline-flex;gap:2px;padding:3px;border-radius:6px;background:#141413;box-shadow:inset 0 1px 2px #000,0 1px 0 rgba(255,255,255,.7)}
.drum b{width:17px;height:24px;display:grid;place-items:center;border-radius:2px;font-size:16px;font-weight:650;color:#f4efe4;
  background:linear-gradient(180deg,#0e0e0d 0,#34332f 28%,#3d3c38 50%,#34332f 72%,#0e0e0d 100%)}
.drum.light b{color:#1c1b19;background:linear-gradient(180deg,#a9a59c 0,#efebe3 28%,#fbf8f2 50%,#efebe3 72%,#a9a59c 100%)}

/* band selector — latching radio push-buttons */
.band{display:flex;gap:4px;padding:4px;border-radius:15px;background:var(--well);
  box-shadow:inset 0 1px 3px rgba(40,34,24,.25),0 1px 0 rgba(255,255,255,.75)}
.band .key{flex:1;padding:0 6px;font-size:14px;height:42px;border-radius:11px;gap:6px}
.band .key.down{background:linear-gradient(180deg,#d9d4ca,#e2ded5);font-weight:750}
.band .key .lamp{width:7px;height:7px}
.band .cnt{font-weight:600;color:var(--ink-3)}
.band .key.down .cnt{color:var(--ink)}

/* control deck (bottom navigation) */
.deck{position:sticky;bottom:0;z-index:5;margin-top:auto;padding:10px 10px 14px;border-radius:24px 24px 0 0;
  background:linear-gradient(180deg,#363531 0,#2a2927 40%,#252422 100%);
  box-shadow:0 -1px 0 rgba(255,255,255,.65),0 -10px 24px -10px rgba(30,25,15,.45),inset 0 1px 0 rgba(255,255,255,.12)}
.deck nav{display:grid;grid-template-columns:repeat(2,1fr) 1.25fr repeat(2,1fr);align-items:end;gap:4px}
.dk{display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;color:#c9c3b8;font-size:12.5px;font-weight:600;position:relative}
.dk .cap{width:54px;height:44px;border-radius:12px;display:grid;place-items:center;
  background:linear-gradient(180deg,#4b4a46 0,#363531 100%);color:#e9e4da;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.13),inset 0 -2px 3px rgba(0,0,0,.3),0 1px 1px rgba(0,0,0,.6),0 6px 10px -4px rgba(0,0,0,.6)}
.dk .ind{width:6px;height:6px;border-radius:50%;background:#4d4b46;box-shadow:inset 0 1px 1px rgba(0,0,0,.6)}
.dk.on{color:#fff}
.dk.on .ind{background:var(--vfd);box-shadow:0 0 8px var(--vfd-glow),0 0 2px var(--vfd)}
.dk.on .cap{transform:translateY(2px);background:linear-gradient(180deg,#e9e5dc,#d8d3c8);color:var(--ink);
  box-shadow:inset 0 1px 3px rgba(0,0,0,.25),0 1px 0 rgba(0,0,0,.5)}
.dk.pay .cap{width:70px;height:54px;border-radius:15px;background:linear-gradient(180deg,#f7c548 0,#e9a812 100%);color:#2a1d00;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -3px 4px rgba(120,70,0,.22),0 1px 1px rgba(0,0,0,.6),0 8px 14px -5px rgba(0,0,0,.6)}
.dk.pay{color:#f3cf6e}
.dk .badge{position:absolute;top:8px;right:calc(50% - 34px);font-family:'Seg7';font-size:11px;color:var(--led);
  background:#0b0d0c;border-radius:5px;padding:3px 4px 2px;text-shadow:0 0 6px var(--led-glow);box-shadow:0 0 0 1.5px #2a2927}

/* aluminium rating plate */
.plate{position:relative;border-radius:10px;padding:14px 18px;
  background:linear-gradient(135deg,#eceeef 0,#cfd3d5 45%,#e7e9ea 70%,#c9cdcf 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 1px 2px rgba(30,30,30,.22),0 6px 14px -8px rgba(30,30,30,.35)}
.screw{position:absolute;width:9px;height:9px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%,#fdfdfd,#a3a8ab 60%,#7c8285);box-shadow:inset 0 0 0 .5px rgba(0,0,0,.3)}
.screw::after{content:"";position:absolute;left:1.5px;right:1.5px;top:4px;height:1px;background:#5e6467;transform:rotate(35deg)}
.screw.tl{left:6px;top:6px}.screw.tr{right:6px;top:6px}.screw.bl{left:6px;bottom:6px}.screw.br{right:6px;bottom:6px}

/* receipt tape */
.slot{height:12px;margin:0 6px;border-radius:7px;background:#121211;box-shadow:inset 0 2px 3px #000,0 1px 0 rgba(255,255,255,.8)}
.tape-wrap{margin:-6px 22px 0;filter:drop-shadow(0 6px 8px rgba(40,34,24,.22))}
.tape{background:#fcfaf4;padding:20px 18px 26px;font-family:'IBM Plex Mono',monospace;font-size:13px;line-height:1.5;color:#2a2823;
  -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%;
  mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%}
.tape .ln{display:flex;justify-content:space-between;gap:10px}
.tape .c{text-align:center}
.tape .cut{border:0;border-top:1.5px dashed #b9b4a8;margin:14px -18px}
.tape .tot{font-weight:600;font-size:16px}
.tape .mut{color:#5f5b52}
`;

const head = (title) => `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title} — Рассрочка</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400..900&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<style>${CSS}`;

const deck = (active, apps = 3) => {
  const k = (id, label, icon) =>
    `<a class="dk${active === id ? ' on' : ''}" href="#"${active === id ? ' aria-current="page"' : ''}><span class="ind"></span><span class="cap">${ic(icon, 22)}</span>${label}${id === 'apps' && apps ? `<span class="badge">${apps}</span>` : ''}</a>`;
  return `<footer class="deck"><nav aria-label="Разделы">
  ${k('today', 'Сегодня', 'gauge')}
  ${k('apps', 'Заявки', 'inbox')}
  <a class="dk pay" href="#"><span class="cap">${ic('ruble', 26, 2.2)}</span>Принять</a>
  ${k('clients', 'Клиенты', 'users')}
  ${k('more', 'Ещё', 'grid')}
</nav></footer>`;
};

// T3 speaker grille (subject's own surface)
function grille(cols = 6, rows = 4, gap = 7, r = 2) {
  let c = '';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    c += `<circle cx="${r + 1 + x * gap}" cy="${r + 1 + y * gap}" r="${r}"/>`;
  const w = (cols - 1) * gap + 2 * r + 2, h = (rows - 1) * gap + 2 * r + 2;
  return `<svg class="grille" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><g fill="#3a3834" opacity=".85">${c}</g><g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".8">${c.replace(/cy="([\d.]+)"/g, (m, v) => `cy="${+v + .6}"`)}</g></svg>`;
}

const page = (name, title, extraCss, body) =>
  fs.writeFileSync(path.join(OUT, `${name}.html`), `${head(title)}${extraCss}</style></head><body>${body}</body></html>`);

/* =================================================================
   1 · СЕГОДНЯ
   ================================================================= */
{
  const plan = 134503, got = 114303;
  // tuning scale, T3 / SK4 radio style
  const W = 338, x0 = 14, x1 = W - 14, max = 140000;
  const X = (v) => x0 + (x1 - x0) * (v / max);
  let ticks = '';
  for (let v = 0; v <= max; v += 5000) {
    const major = v % 25000 === 0;
    ticks += `<line x1="${X(v)}" x2="${X(v)}" y1="${major ? 26 : 31}" y2="40" stroke="#2b2a27" stroke-width="${major ? 1.4 : .9}"/>`;
    if (major) ticks += `<text x="${X(v)}" y="54" text-anchor="middle">${v / 1000}</text>`;
  }
  const scale = `<svg width="${W}" height="62" viewBox="0 0 ${W} 62" role="img" aria-label="Пришло ${money(got)} рублей из плана ${money(plan)}">
    <g font-family="Golos Text" font-size="12" font-weight="600" fill="#55514a">${ticks}</g>
    <line x1="${X(plan)}" x2="${X(plan)}" y1="14" y2="40" stroke="#1d1c1a" stroke-width="2.2"/>
    <text x="${X(plan) - 5}" y="12" text-anchor="end" font-family="Golos Text" font-size="12" font-weight="700" fill="#1d1c1a">план</text>
    <rect x="${X(0)}" y="42.5" width="${X(got) - X(0)}" height="3" rx="1.5" fill="#d65116" opacity=".9"/>
    <line x1="${X(got)}" x2="${X(got)}" y1="4" y2="46" stroke="#e0461c" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="${X(got)}" cy="4" r="3.2" fill="#e0461c"/>
  </svg>`;

  const due = [
    ['Котиев Ислам', 'Холодильник LG GA-B509', 12000, 'amber'],
    ['Мутальева Хадижат', 'AirPods Pro 2', 5000, 'amber'],
    ['Плиева Фатима', 'Пылесос Dyson V12', 3200, 'amber'],
  ];
  const late = [
    ['Евлоева Зарема', 'iPhone 15, 128 ГБ', 15300, '40 дн.'],
    ['Белхароев Магомед', 'Холодильник Samsung', 20200, '20 дн.'],
  ];

  page('1-today', 'Сегодня', `
.hero .vlab{display:flex;justify-content:space-between}
.hero .big{font-size:44px;margin:12px 0 4px}
.hero .big .cur{font-size:28px}
.hero .line{display:flex;align-items:center;justify-content:space-between;margin-top:14px;padding-top:12px;border-top:1px solid rgba(134,247,211,.14)}
.hero .line .seg{font-size:22px}.hero .line .cur{font-size:16px}
.dial{margin-top:12px;padding:10px 12px 6px;border-radius:14px;background:linear-gradient(180deg,#f8f5ec,#efebe0);
  box-shadow:inset 0 1px 3px rgba(40,34,24,.22),0 1px 0 rgba(255,255,255,.8)}
.dial svg{display:block;margin:0 -12px}
.dial .cap{display:flex;justify-content:space-between;font-size:13.5px;color:var(--ink-2);padding:0 2px}
.dial .cap b{color:var(--ink);font-weight:700}
.late{padding:12px}
.late .bezel{border-radius:16px;padding:7px}
.late .vfd{padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.late .seg{font-size:28px}.late .cur{font-size:18px}
.late .vlab{color:rgba(255,120,95,.85)}
.late .vfd .r{text-align:right;font-size:13px;color:rgba(255,170,150,.9);font-weight:600;line-height:1.5}
.meter{display:flex;gap:3px;margin:12px 2px 6px}
.meter span{height:8px;border-radius:2px;flex:1}
.legend{display:flex;justify-content:space-between;font-size:13px;color:var(--ink-2);padding:0 2px}
.legend b{color:var(--ink);font-weight:700}
.legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:0}
.late .rows{margin:10px -12px 0}
.days{font-size:12.5px;font-weight:700;color:#b5260f;background:rgba(216,48,27,.09);border-radius:6px;padding:3px 7px;white-space:nowrap}
.allk{margin:4px 0 0;width:100%}
.counters{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.counters .panel{padding:14px}
.counters .t{font-size:13.5px;color:var(--ink-2);font-weight:600;margin-bottom:10px}
.counters .v{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--ink-2)}
.counters .big{font-size:22px;font-weight:750;color:var(--ink);letter-spacing:-.01em}
`, `<div class="device">
<header class="top">
  <div class="grow"><h1>Сегодня</h1><div class="sub">воскресенье, 15 ноября</div></div>
  <div class="pwr"><span class="lamp green"></span>Касса открыта</div>
  ${grille(5, 4, 7, 2)}
</header>
<main class="content">
  <section class="bezel hero" aria-label="Деньги за день">
    <div class="vfd">
      <div class="vlab"><span>Пришло сегодня</span><span>16 платежей</span></div>
      <div class="big">${seg(got, { lead: 1 })}<span class="cur">₽</span></div>
      <div class="line"><span class="vlab">Ждём ещё</span><span>${seg(20200)}<span class="cur">₽</span></span></div>
    </div>
  </section>
  <div class="dial">
    ${scale}
    <div class="cap"><span>План дня <b>${rub(plan)}</b></span><span><b>85%</b></span></div>
  </div>

  <section class="sec">
    <div class="sech"><h2>Ждём сегодня</h2><span class="drum"><b>0</b><b>3</b></span></div>
    <div class="panel">
      ${due.map(([n, p, a, l]) => `<div class="row"><span class="lamp ${l}"></span>
        <div class="who"><div class="n">${n}</div><div class="p">${p}</div></div>
        <div class="amt">${rub(a)}</div>
        <button class="key yellow sq" aria-label="Принять платёж: ${n}">${ic('ruble', 20, 2.2)}</button></div>`).join('')}
    </div>
  </section>

  <section class="sec">
    <div class="sech"><h2>Просрочки</h2><span class="aside">4 клиента</span></div>
    <div class="panel late">
      <div class="bezel"><div class="vfd led">
        <div><div class="vlab">Должны</div><div style="margin-top:8px">${seg(47300)}<span class="cur">₽</span></div></div>
        <div class="r">8–30 дн.: 3<br>31–90 дн.: 1</div>
      </div></div>
      <div class="meter" aria-hidden="true">
        ${Array.from({ length: 20 }, (_, i) => `<span style="background:${i < 14 ? '#ef8a3a' : i < 20 ? '#c42612' : '#cfc9be'}"></span>`).join('')}
      </div>
      <div class="legend"><span><i style="background:#ef8a3a"></i>8–30 дн. <b>${rub(32000)}</b></span><span><i style="background:#c42612"></i>31–90 дн. <b>${rub(15300)}</b></span></div>
      <div class="rows">
        ${late.map(([n, p, a, d]) => `<div class="row"><span class="lamp red"></span>
          <div class="who"><div class="n">${n}</div><div class="p">${p}</div></div>
          <div class="amt">${rub(a)}<small class="red-t">${d}</small></div>
          <button class="key sq" aria-label="Позвонить: ${n}">${ic('phone', 19)}</button></div>`).join('')}
      </div>
      <button class="key allk">Все должники ${ic('chevron', 18)}</button>
    </div>
  </section>

  <section class="sec counters">
    <div class="panel"><div class="t">Касса за день</div>
      <div class="v"><span class="drum"><b>1</b><b>6</b></span>платежей</div>
      <div class="v" style="margin-top:8px"><span class="drum"><b>0</b><b>1</b></span>сторно</div></div>
    <div class="panel"><div class="t">Придёт за неделю</div>
      <div class="big">${rub(61500)}</div>
      <div class="v" style="margin-top:6px">до 22 ноября, 11 платежей</div></div>
  </section>
</main>
${deck('today')}
</div>`);
}

/* =================================================================
   2 · ЗАЯВКИ
   ================================================================= */
{
  const apps = [
    { lamp: 'amber', st: 'Новая', when: 'сегодня, 09:33', item: 'Телевизор LG 55″ 4K', who: 'Евлоев Адам', src: 'с витрины', phone: '+7 938 000-01-02', price: 54990, term: 12, down: 0, month: 4583 },
    { lamp: 'amber', st: 'Новая', when: 'вчера, 18:10', item: 'Диван угловой «Милан»', who: 'Албакова Лейла', src: 'WhatsApp', phone: '+7 928 000-14-77', price: 68000, term: 6, down: 10000, month: 9667 },
    { lamp: 'amber', st: 'Новая', when: '12 ноября', item: 'Кондиционер', note: '«Ищу кондиционер до 40 000 ₽, срок обсудим»', who: 'Цороев Тимур', src: 'с витрины', phone: '+7 938 000-01-04' },
  ];
  const card = (a) => `<article class="panel app">
    <div class="meta"><span class="lamp ${a.lamp}"></span><span>${a.st}</span><span class="dot"></span><span>${a.when}</span></div>
    <h3>${a.item}</h3>
    <div class="cust">${a.who} · ${a.src}</div>
    ${a.price ? `<div class="bezel mini"><div class="vfd">
      <div class="cell"><span class="vlab">Цена</span><span>${seg(a.price)}</span></div>
      <div class="cell"><span class="vlab">Мес.</span><span>${seg(a.term)}</span></div>
      <div class="cell"><span class="vlab">В месяц</span><span>${seg(a.month)}</span></div>
    </div></div>
    <div class="cond">${a.down ? `Взнос ${rub(a.down)}` : 'Без взноса'} · ${a.term} мес.</div>`
    : `<p class="note">${a.note}</p>`}
    <div class="acts">
      <button class="key sq" aria-label="Позвонить">${ic('phone', 19)}</button>
      <button class="key grey wide">${ic('x', 18, 2.2)}Отказать</button>
      <button class="key green wide">${ic('check', 18, 2.4)}${a.price ? 'Одобрить' : 'Подобрать'}</button>
    </div>
  </article>`;

  page('2-applications', 'Заявки', `
.app{padding:16px 14px 14px;margin-bottom:14px}
.meta{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-2);font-weight:600}
.meta .dot{width:3px;height:3px;border-radius:50%;background:#9b958a}
.app h3{margin:10px 0 2px;font-size:19px;line-height:1.2;font-weight:720;letter-spacing:-.015em}
.cust{font-size:14px;color:var(--ink-2)}
.mini{margin-top:14px;border-radius:15px;padding:6px}
.mini .vfd{display:grid;grid-template-columns:1.35fr .6fr 1fr;padding:10px 12px;gap:6px;border-radius:10px}
.mini .cell{display:flex;flex-direction:column;gap:7px}
.mini .cell + .cell{border-left:1px solid rgba(134,247,211,.14);padding-left:10px}
.mini .seg{font-size:19px}
.mini .vlab{font-size:11.5px}
.cond{font-size:13.5px;color:var(--ink-2);margin:10px 2px 0}
.note{margin:12px 0 0;padding:12px 14px;border-radius:12px;background:#e4e0d7;box-shadow:inset 0 1px 2px rgba(40,34,24,.15);font-size:15px;line-height:1.4}
.acts{display:flex;gap:8px;margin-top:14px}
.tally{display:flex;align-items:center;justify-content:center;gap:16px;font-size:13.5px;color:var(--ink-2);margin:6px 0 4px}
.tally span{display:inline-flex;align-items:center;gap:7px}
`, `<div class="device">
<header class="top">
  <div class="grow"><h1>Заявки</h1><div class="sub">3 новых ждут решения</div></div>
  <span class="drum"><b>0</b><b>3</b></span>
</header>
<main class="content">
  <div class="band" role="tablist">
    <button class="key down" role="tab" aria-selected="true"><span class="lamp amber"></span>Новые <span class="cnt">3</span></button>
    <button class="key" role="tab">В работе <span class="cnt">2</span></button>
    <button class="key" role="tab">Все <span class="cnt">41</span></button>
  </div>
  <div style="height:16px"></div>
  ${apps.map(card).join('')}
  <div class="tally"><span><span class="lamp green"></span>Одобрено за неделю: 6</span><span><span class="lamp"></span>Отказано: 2</span></div>
</main>
${deck('apps')}
</div>`);
}

/* =================================================================
   3 · КЛИЕНТЫ
   ================================================================= */
{
  // steps: p = paid, l = late, n = pending
  const cl = [
    ['Цечоев Беслан', 'Холодильник Indesit ITS 4180'.replace(' ITS 4180',''), 12000, 'просрочка 10 дн.', 'ppln', 'red', true],
    ['Евлоева Зарема', 'iPhone 15, 128 ГБ', 61200, 'просрочка 40 дн.', 'ppplnnnnnn', 'red', true],
    ['Белхароев Магомед', 'Холодильник Samsung RB38', 80800, 'просрочка 20 дн.', 'pplnnnnn', 'red', false],
    ['Котиев Ислам', 'Холодильник LG GA-B509', 48000, 'сегодня · 12 000 ₽', 'ppnnnn', 'amber', false],
    ['Мутальева Хадижат', 'AirPods Pro 2', 10000, 'сегодня · 5 000 ₽', 'ppppnn', 'amber', false],
    ['Яндиев Хасан', 'Samsung Galaxy S24', 75590, '15 дек. · 9 450 ₽', 'pnnnnnnnn', 'green', false],
    ['Мальсагова Лейла', 'Диван угловой «Честер»', 55430, '15 дек. · 11 090 ₽', 'ppnnnnn', 'green', false],
    ['Галаев Руслан', 'Стиральная машина Bosch', 22054, '15 февр. · 5 515 ₽', 'pppppnnnn', 'green', false],
    ['Ахильгова Мадина', 'Samsung Galaxy S24', 83089, 'просрочка 12 дн.', 'plnnnnnnnnn', 'red', false],
    ['Гадиев Ахмед', 'Xiaomi Redmi Note 13', 22166, '18 дек. · 3 700 ₽', 'ppppnnnn', 'green', false],
  ];
  const steps = (s) => `<div class="steps" aria-hidden="true">${[...s].map((c) => `<i class="${c}"></i>`).join('')}</div>`;
  page('3-clients', 'Клиенты', `
.search{display:flex;align-items:center;gap:10px;height:48px;padding:0 14px;border-radius:14px;background:#f8f6f1;color:var(--ink-3);font-size:15px;
  box-shadow:inset 0 1px 3px rgba(40,34,24,.28),0 1px 0 rgba(255,255,255,.8);margin-bottom:12px}
.sum{margin-top:14px}
.sum .vfd{display:flex;align-items:center;justify-content:space-between;padding:12px 14px}
.sum .seg{font-size:24px}.sum .cur{font-size:16px}
.sum .r{text-align:right;font-size:13px;color:var(--vfd-2);font-weight:600;line-height:1.45}
.list .row{align-items:flex-start;padding-top:14px;padding-bottom:14px}
.list .lamp{margin-top:6px}
.list .who .p{margin-bottom:9px}
.steps{display:flex;gap:3px}
.steps i{width:14px;height:6px;border-radius:2px;background:#d6d1c7;box-shadow:inset 0 1px 1px rgba(0,0,0,.12)}
.steps i.p{background:#3fae62;box-shadow:0 0 4px rgba(63,174,98,.4)}
.steps i.l{background:#e1371f;box-shadow:0 0 5px rgba(225,55,31,.5)}
.list .amt small{white-space:nowrap}
.hard{display:inline-block;font-size:12px;font-weight:700;color:#b5260f;margin-left:6px;vertical-align:1px}
.more{display:block;width:100%;margin-top:14px}
`, `<div class="device">
<header class="top">
  <div class="grow"><h1>Клиенты</h1><div class="sub">22 договора в работе</div></div>
  <button class="key orange">${ic('plus', 18, 2.4)}Новая</button>
</header>
<main class="content">
  <div class="search">${ic('search', 20)}Имя, телефон или № договора</div>
  <div class="band" role="tablist">
    <button class="key down" role="tab" aria-selected="true">Все <span class="cnt">22</span></button>
    <button class="key" role="tab">Сегодня <span class="cnt">3</span></button>
    <button class="key" role="tab">Долг <span class="cnt">4</span></button>
    <button class="key" role="tab">Архив</button>
  </div>
  <div class="bezel sum"><div class="vfd">
    <div><div class="vlab">Остаток по всем</div><div style="margin-top:8px">${seg(1284600)}<span class="cur">₽</span></div></div>
    <div class="r">в этом месяце<br>ждём ${rub(186300)}</div>
  </div></div>
  <section class="sec">
    <div class="sech"><h2>Сначала — кто в долгу</h2></div>
    <div class="panel list">
    ${cl.map(([n, p, a, next, st, lamp, hard]) => `<div class="row"><span class="lamp ${lamp}"></span>
      <div class="who"><div class="n">${n}${hard ? '<span class="hard">тяжело</span>' : ''}</div><div class="p">${p}</div>${steps(st)}</div>
      <div class="amt">${rub(a)}<small class="${lamp === 'red' ? 'red-t' : ''}">${next.replace(/ (\d) /g, ' $1' + NB).replace(' ₽', NB + '₽')}</small></div></div>`).join('')}
    </div>
    <button class="key more">Показать ещё 12</button>
  </section>
</main>
${deck('clients')}
</div>`);
}

/* =================================================================
   4 · КАРТОЧКА ДОГОВОРА
   ================================================================= */
{
  const sched = [
    ['p', '6 сен.', 4000, 'взнос'],
    ['p', '6 окт.', 6000, 'внесён 15.11'],
    ['l', '5 нояб.', 6000, '10 дн. долг'],
    ['n', '5 дек.', 6000, 'ждём'],
  ];
  page('4-contract', 'Договор Т-000017', `
.bar{display:flex;align-items:center;justify-content:space-between;padding:14px 14px 4px}
.bar .no{font-size:14px;font-weight:650;color:var(--ink-2);letter-spacing:.02em}
.client{display:flex;align-items:flex-start;gap:12px;padding:12px 4px 4px}
.client h1{margin:0;font-size:25px;line-height:1.15;font-weight:750;letter-spacing:-.02em}
.client .st{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:14px;font-weight:650;color:#b5260f}
.client .ph{font-size:14px;color:var(--ink-2);margin-top:4px}
.client .k{display:flex;gap:8px;margin-left:auto}
.memo{margin:12px 4px 0;font-size:14px;color:var(--ink-2);line-height:1.4}
.memo b{color:var(--ink);font-weight:600}
.hero{margin-top:16px}
.hero .top2{display:flex;justify-content:space-between}
.hero .big{font-size:40px;margin:12px 0 2px}.hero .big .cur{font-size:26px}
.hero .of{font-size:13px;color:var(--vfd-2);font-weight:600}
.till{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid rgba(134,247,211,.14)}
.till .seg{font-size:20px}.till .cur{font-size:15px}
.kassa{margin-top:16px;border-radius:22px;padding:14px;background:linear-gradient(180deg,#363531,#2a2927);color:#ece7dd;
  box-shadow:0 1px 0 rgba(255,255,255,.8),0 14px 28px -14px rgba(30,25,15,.6),inset 0 1px 0 rgba(255,255,255,.1)}
.kassa .hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;font-size:15px;font-weight:700}
.kassa .hd .lab{display:flex;align-items:center;gap:8px}
.kassa .hd small{font-size:13px;font-weight:600;color:#bfb9ad}
.amtwin{border-radius:12px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between}
.amtwin .seg{font-size:34px}.amtwin .cur{font-size:22px}
.presets{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:12px 0}
.presets .key{height:52px;flex-direction:column;gap:1px;font-size:15px;padding:0 4px}
.presets .key small{font-size:12px;font-weight:550;opacity:.75}
.presets .key.down{background:linear-gradient(180deg,#e9e5dc,#d8d3c8);color:var(--ink);box-shadow:inset 0 1px 3px rgba(0,0,0,.3),0 1px 0 rgba(255,255,255,.08)}
.slide{display:grid;grid-template-columns:1fr 1fr;position:relative;height:44px;border-radius:12px;background:#151514;
  box-shadow:inset 0 1px 3px #000,0 1px 0 rgba(255,255,255,.08);padding:4px;margin-bottom:12px}
.slide span{position:relative;z-index:1;display:grid;place-items:center;font-size:14.5px;font-weight:650;color:#9d978c}
.slide span.on{color:var(--ink)}
.slide .thumb{position:absolute;top:4px;bottom:4px;left:4px;width:calc(50% - 4px);border-radius:9px;
  background:linear-gradient(90deg,#d8d3c8,#efebe3 50%,#d8d3c8);box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(0,0,0,.5)}
.punch{width:100%;height:60px;font-size:18px;border-radius:15px}
.remind{display:flex;gap:8px;margin-top:12px}
.seq{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.step{border-radius:13px;padding:10px 9px 11px;background:linear-gradient(180deg,#fbfaf7,#ebe8e1);
  box-shadow:inset 0 1px 0 #fff,0 1px 1px rgba(40,34,24,.25),0 5px 10px -4px rgba(40,34,24,.28)}
.step .lamp{width:8px;height:8px}
.step .d{font-size:13px;color:var(--ink-2);font-weight:600;margin-top:9px}
.step .a{font-size:16px;font-weight:750;margin-top:2px;letter-spacing:-.01em;white-space:nowrap}
.step .s{font-size:12px;color:var(--ink-2);margin-top:3px;line-height:1.25}
.step.l{background:linear-gradient(180deg,#fff3ef,#f6e2db)}
.step.l .s,.step.l .d{color:#b5260f}
.step.n{background:linear-gradient(180deg,#e2ded5,#dbd6cc);box-shadow:inset 0 1px 3px rgba(40,34,24,.22)}
.goods .plate{display:flex;flex-direction:column;gap:4px;padding:16px 22px}
.goods .t{font-size:16.5px;font-weight:700}
.goods .m{font-size:13.5px;color:#4b4f52}
.goods .ln{display:flex;justify-content:space-between;font-size:14px;color:#3a3e41;margin-top:6px}
.goods .ln b{color:#1d1c1a}
`, `<div class="device">
<div class="bar">
  <button class="key sq" aria-label="Назад">${ic('back', 20)}</button>
  <span class="no">Договор Т-000017</span>
  <button class="key sq" aria-label="Ещё действия">${ic('more', 20, 2.6)}</button>
</div>
<main class="content">
  <div class="client">
    <div><h1>Цечоев Беслан</h1>
      <div class="st"><span class="lamp red"></span>Платит тяжело</div>
      <div class="ph">+7 938 000-22-17</div></div>
    <div class="k"><button class="key sq" aria-label="Позвонить">${ic('phone', 19)}</button></div>
  </div>
  <p class="memo"><b>«Задержали зарплату, обещал до 20-го»</b> — Ибрагим, 15 нояб.</p>

  <section class="bezel hero" aria-label="Остаток по договору"><div class="vfd">
    <div class="top2"><span class="vlab">Осталось</span><span class="of">из ${rub(22000)}</span></div>
    <div class="big">${seg(12000, { lead: 1 })}<span class="cur">₽</span></div>
    <div class="till"><span class="vlab">След. · 5 дек.</span><span>${seg(6000)}<span class="cur">₽</span></span></div>
  </div></section>

  <section class="kassa" aria-label="Принять платёж">
    <div class="hd"><span class="lab">${ic('register', 20)}Касса</span><small>просрочка с 5 ноября</small></div>
    <div class="well anth" style="border-radius:16px;padding:4px"><div class="vfd amtwin">
      <span class="vlab">К оплате</span><span>${seg(6000, { lead: 2 })}<span class="cur">₽</span></span>
    </div></div>
    <div class="presets">
      <button class="key down">${rub(6000)}<small>за ноябрь</small></button>
      <button class="key dark">${rub(12000)}<small>закрыть</small></button>
      <button class="key dark">Другая<small>сумма</small></button>
    </div>
    <div class="slide" role="radiogroup" aria-label="Способ оплаты"><i class="thumb"></i><span class="on">Наличные</span><span>Перевод</span></div>
    <button class="key yellow punch">${ic('receipt', 22, 2)}Пробить ${rub(6000)}</button>
  </section>
  <div class="remind">
    <button class="key green wide big">${ic('chat', 20, 2)}Напомнить в WhatsApp</button>
  </div>

  <section class="sec">
    <div class="sech"><h2>График</h2><span class="aside">взнос + 3 платежа</span></div>
    <div class="seq">
      ${sched.map(([s, d, a, t]) => `<div class="step ${s}"><span class="lamp ${s === 'p' ? 'green' : s === 'l' ? 'red' : ''}"></span>
        <div class="d">${d}</div><div class="a">${rub(a)}</div><div class="s">${t}</div></div>`).join('')}
    </div>
  </section>

  <section class="sec">
    <div class="sech"><h2>Чековая лента</h2><span class="aside">2 платежа</span></div>
    <div class="slot"></div>
    <div class="tape-wrap"><div class="tape">
      <div class="c">ЭЛЕКТРОНИКА НАЗРАНЬ</div>
      <div class="c mut">договор Т-000017</div>
      <hr class="cut">
      <div class="ln"><span>15.11.26</span><span>14:08</span></div>
      <div class="ln"><span>ПЛАТЁЖ ЗА 6 ОКТ.</span><span>2/4</span></div>
      <div class="ln mut"><span>перевод · Ибрагим М.</span></div>
      <div class="ln tot"><span>ИТОГ</span><span>=6${NB}000,00</span></div>
      <hr class="cut">
      <div class="ln"><span>06.09.26</span><span>11:42</span></div>
      <div class="ln"><span>ПЕРВЫЙ ВЗНОС</span><span>1/4</span></div>
      <div class="ln mut"><span>наличные · Ибрагим М.</span></div>
      <div class="ln tot"><span>ИТОГ</span><span>=4${NB}000,00</span></div>
      <hr class="cut">
      <div class="ln"><span>ВНЕСЕНО ВСЕГО</span><span>10${NB}000,00</span></div>
    </div></div>
  </section>

  <section class="sec goods">
    <div class="sech"><h2>Товар</h2></div>
    <div class="plate"><i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>
      <div class="t">Холодильник Indesit ITS 4180 W</div>
      <div class="m">выдан 6 сентября 2026 · гарантия до 06.09.2027</div>
      <div class="ln"><span>Цена в рассрочку</span><b>${rub(22000)}</b></div>
      <div class="ln"><span>Условия</span><b>${rub(4000)} + 3 × ${rub(6000)}</b></div>
    </div>
  </section>
</main>
${deck('clients')}
</div>`);
}

/* =================================================================
   5 · ЕЩЁ
   ================================================================= */
{
  const groups = [
    ['Деньги', 'dark', [['register', 'Касса'], ['calc', 'Калькулятор'], ['chart', 'Отчёты']]],
    ['Магазин', '', [['box', 'Товары'], ['badge', 'Сотрудники'], ['chat', 'WhatsApp и город']]],
    ['Настройки', 'grey', [['tag', 'Варианты рассрочки'], ['sliders', 'Настройки'], ['store', 'Магазин']]],
  ];
  page('5-more', 'Ещё', `
.owner{display:flex;align-items:center;gap:12px}
.mono{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:16px;color:#2a2c2e;
  background:radial-gradient(circle at 35% 30%,#fafafa,#c9cdcf 70%,#aeb3b6);box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(0,0,0,.3),0 0 0 3px #d3cec4}
.qa .well{display:flex;flex-direction:column;gap:6px;padding:6px;border-radius:20px}
.qa .two{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.qa .key.big{height:60px;font-size:17px;border-radius:15px}
.qa .two .key{height:54px;font-size:15.5px;padding:0 10px}
.grp{display:flex;align-items:center;gap:10px;margin:22px 4px 10px;font-size:13px;font-weight:700;color:var(--ink-2);letter-spacing:.06em;text-transform:uppercase}
.grp::after{content:"";flex:1;height:2px;background:linear-gradient(180deg,rgba(40,34,24,.13) 0 1px,rgba(255,255,255,.9) 1px 2px)}
.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pad .key{height:88px;flex-direction:column;gap:8px;padding:8px 6px;white-space:normal;text-align:center;font-size:13.5px;line-height:1.2;border-radius:14px}
.pad .key svg{flex:none}
.calc{margin-top:26px}
.calc .vfd{display:grid;grid-template-columns:1fr auto;gap:4px 10px;align-items:end;padding:14px 16px}
.calc .seg{font-size:34px}.calc .cur{font-size:20px}
.calc .eq{font-size:13px;color:var(--vfd-2);font-weight:600;grid-column:1/-1}
.calc .band{margin-top:10px}
.foot{margin-top:26px}
.foot .plate{display:flex;align-items:center;gap:14px;padding:16px 22px}
.foot .t{font-size:14px;font-weight:700;color:#1f2224}
.foot .m{font-size:12.5px;color:#43474a;margin-top:2px}
.foot .key{margin-left:auto}
`, `<div class="device">
<header class="top">
  <div class="owner grow"><span class="mono">ЭН</span><div><h1 style="font-size:22px">Электроника Назрань</h1><div class="sub">Мальсагов Ибрагим · владелец</div></div></div>
</header>
<main class="content">
  <section class="qa"><div class="well">
    <button class="key orange big">${ic('fileplus', 22, 2)}Новая рассрочка</button>
    <div class="two">
      <button class="key yellow">${ic('ruble', 20, 2.2)}Принять платёж</button>
      <button class="key">${ic('userplus', 20)}Новый клиент</button>
    </div>
  </div></section>

  ${groups.map(([g, cls, items]) => `<div class="grp">${g}</div><div class="pad">
    ${items.map(([icn, l]) => `<button class="key ${cls}">${ic(icn, 24)}<span>${l}</span></button>`).join('')}
  </div>`).join('')}

  <section class="calc">
    <div class="sech"><h2>Быстрый расчёт</h2><span class="aside">iPhone 16, 128 ГБ</span></div>
    <div class="bezel"><div class="vfd">
      <span class="vlab">В месяц</span><span></span>
      <span>${seg(9165, { lead: 1 })}<span class="cur">₽</span></span><span class="vlab" style="align-self:end">× 10 мес.</span>
      <span class="eq">цена ${rub(96650)} − взнос ${rub(5000)}</span>
    </div></div>
    <div class="band">
      <button class="key">3 мес.</button><button class="key">6 мес.</button><button class="key down"><span class="lamp mint"></span>10 мес.</button><button class="key">12 мес.</button>
    </div>
  </section>

  <section class="foot"><div class="plate"><i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>
    <div><div class="t">Рассрочка КР-61</div><div class="m">версия 2.4 · ноябрь 2026</div></div>
    <button class="key grey">${ic('logout', 18)}Выйти</button>
  </div></section>
</main>
${deck('more')}
</div>`);
}
console.log('built');
