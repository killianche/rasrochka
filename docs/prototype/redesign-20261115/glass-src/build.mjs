// «Капля» — Liquid Glass prototype of the Rasrochka store cabinet.
// Builds five static 390 px screens into /tmp/redesign-out4/glass/.
import fs from 'node:fs';

const OUT = '/tmp/redesign-out4/glass';
const HERE = '/tmp/redesign-tools4/glass';
fs.mkdirSync(OUT, { recursive: true });

const b64 = (f) => fs.readFileSync(`${HERE}/fonts/${f}`).toString('base64');
const FONT_CSS = `
@font-face{font-family:'Onest';font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${b64('onest-cyrillic-wght-normal.woff2')}) format('woff2');unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:'Onest';font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${b64('onest-latin-ext-wght-normal.woff2')}) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:'Onest';font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${b64('onest-latin-wght-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
`;

// ---------- helpers ----------
const NB = ' ';
const fmt = (n) => new Intl.NumberFormat('ru-RU').format(n).replace(/\s/g, NB);
const rub = (n, cls = '') => `<span class="num ${cls}">${fmt(n)}<span class="rub">${NB}₽</span></span>`;

const P = {
  calendar: '<rect x="3" y="4.5" width="18" height="17" rx="3.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="3.75"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  chatDots: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
  box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M11 18h2"/>',
  headphones: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  tv: '<rect x="2" y="7" width="20" height="14" rx="2.5"/><path d="m17 2-5 5-5-5"/>',
  snow: '<path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>',
  fridge: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M5 10h14M9 5.5v1.5M9 13v3"/>',
  washer: '<rect x="3.5" y="2" width="17" height="20" rx="3"/><circle cx="12" cy="13" r="5"/><path d="M7 5.5h.01M10 5.5h.01"/>',
  vacuum: '<path d="M6 21h4a3 3 0 0 0 3-3V5a3 3 0 0 1 6 0v3"/><rect x="3" y="15" width="8" height="6" rx="2"/><path d="M19 8v4"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  filePlus: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M9 15h6M12 18v-6"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6.5h8M16 14v4M16 10.5h.01M12 10.5h.01M8 10.5h.01M12 14.5h.01M8 14.5h.01M12 18h.01M8 18h.01"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
  badge: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M15 9.5h3M15 13h3M5.8 17a3.3 3.3 0 0 1 6.4 0"/>',
  pin: '<path d="M20 10c0 5-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4.5M12 8h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  sort: '<path d="m3 16 4 4 4-4M7 20V4M11 4h10M11 8h7M11 12h4"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  pen: '<path d="M12 20h9"/><path d="M16.38 3.62a2.12 2.12 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.86.5l-2.87.84.84-2.87a2 2 0 0 1 .5-.86z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
};
const ic = (n, s = 20, cls = '') =>
  `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

// ---------- design tokens + components ----------
const CSS = `
${FONT_CSS}
:root{
  /* palette */
  --navy-950:#071B2E; --navy-900:#0C2236; --navy-700:#2E4862; --slate-600:#41586F; --slate-500:#536A82;
  --blue-700:#0F5D93; --blue-600:#1570A8; --blue-500:#1F7BBE; --blue-300:#7CC4FF; --cyan-200:#A6E4F5; --ice-50:#EEF5FC;
  --red-700:#A82E28; --red-600:#BE3A33; --amber-700:#86500A; --green-700:#11613F;
  /* semantic */
  --bg:var(--ice-50); --ink:var(--navy-900); --ink-2:var(--navy-700); --ink-3:var(--slate-600);
  --accent:var(--blue-600); --accent-ink:#0E5A8A; --negative:var(--red-600); --negative-ink:var(--red-700); --warn-ink:var(--amber-700); --positive-ink:var(--green-700);
  --liquid:linear-gradient(180deg,#1A71B0 0%,#13659F 46%,#0D5586 100%);
  --glass-fill:linear-gradient(160deg,rgba(255,255,255,.66),rgba(255,255,255,.40));
  --glass-blur:blur(22px) saturate(175%);
  --glass-shadow:inset 0 1px 1px rgba(255,255,255,.85),inset 0 -12px 24px -16px rgba(70,140,210,.28),0 1px 2px rgba(15,55,100,.06),0 16px 36px -16px rgba(15,70,130,.30);
  --rim:linear-gradient(150deg,rgba(255,255,255,1) 0%,rgba(255,255,255,.45) 26%,rgba(255,255,255,.06) 52%,rgba(255,255,255,.35) 78%,rgba(255,255,255,.95) 100%);
  --r-widget:26px; --r-ctl:999px; --gap:12px; --pad:16px;
  --ease-out:cubic-bezier(.22,1,.36,1);
}
*{box-sizing:border-box}
html,body{margin:0}
body{width:390px;min-height:844px;position:relative;overflow-x:hidden;background:linear-gradient(180deg,#EEF5FC 0%,#E8F1FA 60%,#EAF1FB 100%);
  font-family:'Onest',system-ui,sans-serif;color:var(--ink);font-size:15px;line-height:1.35;-webkit-font-smoothing:antialiased;letter-spacing:-.003em}
::selection{background:rgba(21,112,168,.22)}
button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
a{color:inherit;text-decoration:none}
.num{font-variant-numeric:tabular-nums;white-space:nowrap;font-feature-settings:'tnum' 1}
.rub{font-weight:inherit}
.sm-rub .rub{font-size:max(12px,.62em);letter-spacing:0;margin-left:.02em}
.ic{flex:none;display:block}

/* scene: living light with soft blue pools */
.scene{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.blob{position:absolute;border-radius:50%}
main{position:relative;z-index:1;padding:0 var(--pad) 112px}

/* ---------- glass material ---------- */
.glass{position:relative;isolation:isolate;background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);box-shadow:var(--glass-shadow);border-radius:var(--r-widget)}
.glass::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;background:var(--rim);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none;z-index:2}
.glass::after{content:"";position:absolute;inset:0;border-radius:inherit;background:radial-gradient(120% 70% at 18% -8%,rgba(255,255,255,.55),rgba(255,255,255,0) 58%);pointer-events:none;z-index:-1}
.glass.rose{--glass-fill:linear-gradient(160deg,rgba(255,244,243,.78),rgba(255,233,231,.55));
  --glass-shadow:inset 0 1px 1px rgba(255,255,255,.9),inset 0 -12px 24px -16px rgba(210,90,80,.22),0 1px 2px rgba(120,30,20,.06),0 16px 36px -16px rgba(150,50,40,.25)}
.chip-glass{background:rgba(255,255,255,.55);backdrop-filter:blur(12px) saturate(160%);-webkit-backdrop-filter:blur(12px) saturate(160%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(255,255,255,.55),0 6px 16px -10px rgba(15,70,130,.35)}
.liquid{position:relative;isolation:isolate;color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,0) 48%),var(--liquid);
  box-shadow:inset 0 1.5px 1px rgba(255,255,255,.55),inset 0 -6px 14px -6px rgba(140,220,255,.55),0 10px 24px -10px rgba(21,112,168,.65)}

/* ---------- status bar + Dynamic Island (the Drop) ---------- */
.status{position:relative;z-index:5;height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 30px 0 36px;font-weight:600;font-size:16px}
.status .sys{display:flex;gap:6px;align-items:center}
.island{position:absolute;z-index:6;left:50%;transform:translateX(-50%);color:#fff;isolation:isolate;
  background:radial-gradient(140% 120% at 50% -20%,rgba(40,90,140,.92),rgba(8,26,44,.94) 55%);
  backdrop-filter:url(#lens);-webkit-backdrop-filter:url(#lens);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.35),inset 0 -1px 1px rgba(120,200,255,.25),0 14px 30px -12px rgba(5,30,55,.55)}
.island::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;background:linear-gradient(160deg,rgba(255,255,255,.55),rgba(255,255,255,.04) 40%,rgba(140,210,255,.10) 70%,rgba(160,220,255,.6));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
.island.compact{top:10px;height:37px;border-radius:999px;display:flex;align-items:center;gap:10px;padding:0 14px 0 5px;font-size:13px;font-weight:600;white-space:nowrap}
.i-av{width:27px;height:27px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;letter-spacing:.02em;
  background:linear-gradient(180deg,#2C86C9,#11598F);box-shadow:inset 0 1px 1px rgba(255,255,255,.45)}
.island .i-dot{width:6px;height:6px;border-radius:50%;background:#7FE0B0;box-shadow:0 0 0 3px rgba(127,224,176,.18)}
.island.compact .i-sum{color:#BFE6FF}
.island.wide{top:8px;width:374px;border-radius:40px;padding:14px 14px 14px 16px}
.i-row{display:flex;align-items:center;gap:12px}
.i-av.lg{width:46px;height:46px;font-size:16px}
.i-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.i-txt>b{font-size:17px;font-weight:650;letter-spacing:-.01em}
.i-txt>span{font-size:13px;color:#B9D3EA}
.i-amt{text-align:right}
.i-amt>b{display:block;font-size:24px;font-weight:650;letter-spacing:-.02em}
.i-amt>span{font-size:12.5px;color:#9FD6FF}
.i-actions{display:flex;gap:8px;margin-top:12px}
.i-btn{height:44px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:650;font-size:15px}
.i-btn.ghost{width:44px;background:rgba(255,255,255,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}
.i-btn.ghost.text{width:auto;padding:0 16px}
.i-btn.go{flex:1;color:#06223A;background:linear-gradient(180deg,#E9F7FF,#B9E3FF);box-shadow:inset 0 1px 0 #fff,inset 0 -4px 10px -4px rgba(60,150,220,.55),0 6px 14px -6px rgba(0,0,0,.4)}
.i-prog{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:12.5px;color:#B9D3EA}
.i-prog i{flex:1;height:5px;border-radius:9px;background:rgba(255,255,255,.14);overflow:hidden;display:block}
.i-prog i>b{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#7CC4FF,#BDEBFF)}

/* ---------- headers ---------- */
.head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:14px 2px 18px}
.head h1{margin:0;font-size:36px;line-height:1.02;font-weight:680;letter-spacing:-.03em}
.head p{margin:6px 0 0;font-size:15px;color:var(--ink-3)}
.pill{height:40px;border-radius:999px;display:inline-flex;align-items:center;gap:7px;padding:0 15px 0 12px;font-weight:600;font-size:15px;color:var(--accent-ink);white-space:nowrap}
.circle{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;color:var(--accent-ink);flex:none}

/* ---------- bento ---------- */
.bento{display:grid;grid-template-columns:1fr 1fr;gap:var(--gap)}
.span2{grid-column:span 2}
.w{padding:15px 16px 16px;min-width:0}
.w-t{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:14px;font-weight:600;color:var(--ink-2)}
.w-t .l{display:flex;align-items:center;gap:6px}
.w-t .ic{color:var(--ink-3)}
.w-v{font-size:28px;line-height:1.1;font-weight:650;letter-spacing:-.025em;margin-top:6px}
.w-s{font-size:13px;color:var(--ink-3);margin-top:2px}

/* vessel: today's money as liquid level */
.vessel{height:262px;overflow:hidden;padding:0}
.vessel .band{position:absolute;left:18px;right:18px;top:13px;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--ink-2);z-index:3}
.vessel .band b{font-weight:650;color:var(--ink)}
.vessel .band .wait{display:flex;align-items:center;gap:6px;font-weight:600;color:var(--accent-ink)}
.vessel .mark{position:absolute;left:0;right:0;top:40px;border-top:1.5px dashed rgba(21,112,168,.28);z-index:1}
.vessel .water{position:absolute;left:0;right:0;bottom:0;z-index:0}
.vessel .water .body{position:absolute;inset:14px 0 0 0;background:var(--liquid)}
.vessel .water svg{position:absolute;left:0;top:0;width:100%;height:28px}
.vessel .in{position:absolute;left:18px;right:18px;bottom:18px;color:#fff;z-index:3}
.vessel .in .lab{font-size:15px;font-weight:550;color:#E3F3FF}
.vessel .in .big{font-size:56px;line-height:1;font-weight:680;letter-spacing:-.035em;margin:6px 0 10px}
.vessel .in .vr{display:flex;align-items:center;justify-content:space-between;gap:8px}
.vessel .in .vr>span{font-size:14px;color:#DDF0FF}
.bub{position:absolute;border-radius:50%;border:1.2px solid rgba(255,255,255,.45);background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.55),rgba(255,255,255,.05) 60%);z-index:2}
.tag-l{height:30px;border-radius:999px;padding:0 12px;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:#fff;
  background:rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 0 0 1px rgba(255,255,255,.14);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}

/* overdue tile */
.od{display:flex;flex-direction:column}
.od .w-v{color:var(--negative-ink)}
.od-btn{height:42px;margin-top:auto;font-size:14px;padding:0 8px;gap:5px;color:var(--negative-ink)}
.stack{display:flex;gap:3px;height:10px;margin:14px 0 12px}
.stack i{display:block;height:100%;border-radius:6px}
.leg{display:flex;flex-direction:column;gap:9px}
.leg div{display:flex;flex-direction:column;gap:1px}
.leg div>span{display:flex;align-items:center;gap:7px;font-size:13px;color:var(--ink-3)}
.leg div>span::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
.leg div>b{font-size:15px;font-weight:620;padding-left:15px}
.mini-bars{display:flex;align-items:flex-end;gap:7px;height:30px;margin-top:10px}
.mini-bars i{flex:1;border-radius:6px;background:rgba(21,112,168,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)}
.mini-bars i.on{background:var(--liquid)}
.mini-x{display:flex;gap:7px;margin-top:4px}
.mini-x>span{flex:1;text-align:center;font-size:12px;color:var(--ink-3)}
.staff{display:flex;flex-direction:column;gap:5px;margin-top:9px}
.staff div{display:flex;justify-content:space-between;font-size:13px;color:var(--ink-3)}
.staff div>b{color:var(--ink);font-weight:600}

/* list widget */
.lst-h{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 6px}
.lst-h h2{margin:0;font-size:19px;font-weight:650;letter-spacing:-.015em}
.lst-h .meta{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--negative-ink);font-weight:600}
.row{display:flex;align-items:center;gap:12px;padding:11px 16px;position:relative}
.row + .row::before{content:"";position:absolute;left:16px;right:16px;top:0;height:1px;background:linear-gradient(90deg,rgba(80,130,180,.18),rgba(80,130,180,.10))}
.row .who{flex:1;min-width:0}
.row .who>b{display:block;font-size:16px;font-weight:620;letter-spacing:-.01em}
.row .who>span{display:block;font-size:13px;color:var(--ink-3);margin-top:1px}
.row .end{text-align:right;flex:none}
.row .amt{display:block;font-size:16px;font-weight:640}
.row .days{display:block;font-size:13px;margin-top:1px}
.days{font-weight:650}
.days.hot{color:var(--negative-ink)}
.days.warm{color:var(--warn-ink)}
.call{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:var(--accent-ink);flex:none}

.strip{display:flex;align-items:center;gap:12px;padding:14px 14px 14px 16px}
.strip .t{flex:1;min-width:0}
.strip .t>span{display:block;font-size:13px;color:var(--ink-3)}
.strip .t>b{display:block;font-size:24px;font-weight:650;letter-spacing:-.02em;margin-top:2px}

/* ---------- dock: capsule tabs + accept drop ---------- */
.dock{position:absolute;z-index:8;left:14px;right:14px;bottom:20px;display:flex;gap:10px;align-items:center}
.tabs{flex:1;height:66px;border-radius:999px;display:flex;align-items:center;padding:5px;
  backdrop-filter:url(#lens);-webkit-backdrop-filter:url(#lens);
  --glass-fill:linear-gradient(160deg,rgba(255,255,255,.58),rgba(255,255,255,.34))}
.tab{flex:1;height:56px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:12px;font-weight:600;color:var(--ink-2);position:relative}
.tab.on{color:var(--accent-ink);background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(225,240,252,.75));
  box-shadow:inset 0 1px 0 #fff,inset 0 -3px 8px -3px rgba(21,112,168,.25),0 4px 12px -6px rgba(15,70,130,.35)}
.tab.on .ic{transform:scale(1.08)}
.badge{position:absolute;top:4px;left:calc(50% + 6px);min-width:19px;height:19px;padding:0 5px;border-radius:999px;font-size:12px;font-weight:700;line-height:19px;text-align:center;color:#fff;background:var(--accent);box-shadow:0 0 0 2px rgba(255,255,255,.9)}
.fab{width:66px;height:66px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:12px;font-weight:650;flex:none}
.edge-fade{position:absolute;left:0;right:0;bottom:0;height:120px;z-index:7;pointer-events:none;
  background:linear-gradient(180deg,rgba(234,241,251,0),rgba(234,241,251,.7) 70%)}

/* ---------- common controls ---------- */
.seg{display:flex;padding:4px;border-radius:999px;height:46px;gap:4px}
.seg a{flex:1;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:7px;font-size:15px;font-weight:600;color:var(--ink-2);white-space:nowrap}
.seg a.on{color:var(--accent-ink);background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(228,242,253,.8));box-shadow:inset 0 1px 0 #fff,0 4px 12px -6px rgba(15,70,130,.4)}
.seg a em{font-style:normal;font-size:13px;min-width:22px;height:22px;border-radius:999px;display:grid;place-items:center;padding:0 6px;background:rgba(21,112,168,.12);color:var(--accent-ink)}
.btn{height:52px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:9px;font-size:16px;font-weight:650;padding:0 18px;white-space:nowrap}
.btn.sec{color:var(--ink)}
.btn.neg{color:var(--negative-ink)}
.chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:999px;font-size:13px;font-weight:600;white-space:nowrap}
.chip.new{color:var(--accent-ink);background:rgba(21,112,168,.11)}
.chip.red{color:var(--negative-ink);background:rgba(190,58,51,.11)}
.chip.amber{color:var(--warn-ink);background:rgba(200,130,20,.14)}
.chip.ok{color:var(--positive-ink);background:rgba(22,113,77,.11)}
.chip.mute{color:var(--ink-2);background:rgba(65,88,111,.10)}
.sec-h{display:flex;align-items:baseline;justify-content:space-between;margin:24px 4px 10px}
.sec-h h2{margin:0;font-size:20px;font-weight:650;letter-spacing:-.015em}
.sec-h>span{font-size:14px;color:var(--ink-3)}
.foot{margin:18px 4px 0;font-size:13px;color:var(--ink-3);text-align:center}

/* applications */
.app{padding:18px 18px 16px;margin-bottom:14px}
.app-top{display:flex;gap:12px;align-items:flex-start}
.tile{width:48px;height:48px;border-radius:16px;display:grid;place-items:center;color:var(--accent-ink);flex:none}
.app-top h3{margin:1px 0 0;font-size:19px;line-height:1.2;font-weight:650;letter-spacing:-.015em;text-wrap:balance}
.app-top .when{font-size:13px;color:var(--ink-3);margin-top:4px}
.eq{display:flex;align-items:center;gap:10px;margin:16px 0 4px;padding:14px 14px;border-radius:20px}
.eq .c{flex:1;min-width:0}
.eq .c>span{display:block;font-size:13px;color:var(--ink-3)}
.eq .c>b{display:block;font-size:24px;font-weight:650;letter-spacing:-.02em;margin-top:2px}
.eq .arrow{color:var(--ink-3)}
.terms{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.buyer{display:flex;align-items:center;gap:10px;margin-top:14px;padding-top:14px;position:relative}
.buyer::before{content:"";position:absolute;left:0;right:0;top:0;height:1px;background:rgba(80,130,180,.16)}
.buyer .t{flex:1;min-width:0}
.buyer .t>b{display:block;font-size:15px;font-weight:600}
.buyer .t>span{display:block;font-size:14px;color:var(--ink-3);margin-top:1px}
.acts{display:flex;gap:10px;margin-top:14px}
.acts .btn{flex:1}
.acts .btn.sec{flex:none;padding:0 16px}
.quote{font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-.015em;margin:14px 0 2px;text-wrap:balance}

/* clients */
.search{display:flex;align-items:center;gap:10px;height:50px;border-radius:999px;padding:0 6px 0 16px;color:var(--ink-3);font-size:15px}
.search>span{flex:1}
.filters{display:flex;gap:8px;margin-top:12px}
.filters a{height:38px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;padding:0 13px;font-size:14px;font-weight:600;color:var(--ink-2);white-space:nowrap}
.filters a.on{color:#fff}
.filters a em{font-style:normal;font-weight:600;opacity:.8}
.filters a.on em{opacity:.9}
.grp{padding:4px 0}
.c-row{display:flex;gap:12px;padding:13px 16px;position:relative;align-items:flex-start}
.c-row + .c-row::before{content:"";position:absolute;left:68px;right:16px;top:0;height:1px;background:rgba(80,130,180,.15)}
.c-ic{width:40px;height:40px;border-radius:14px;display:grid;place-items:center;color:var(--accent-ink);flex:none}
.c-ic.red{color:var(--negative-ink)}
.c-mid{flex:1;min-width:0}
.c-mid>b{display:block;font-size:16px;font-weight:620;letter-spacing:-.01em}
.c-mid > span{display:block;font-size:13px;color:var(--ink-3);margin-top:1px}
.c-mid .st{margin-top:7px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--ink-3)}
.c-end{text-align:right;flex:none}
.c-end>b{display:block;font-size:16px;font-weight:640}
.c-end>span{display:block;font-size:12px;color:var(--ink-3);margin-top:2px}
.prog{height:4px;border-radius:9px;background:rgba(21,112,168,.12);margin-top:9px;overflow:hidden}
.prog i{display:block;height:100%;border-radius:9px;background:var(--liquid)}
.prog.red i{background:linear-gradient(90deg,#D9574F,#BE3A33)}
.show-all{display:flex;align-items:center;gap:12px;padding:15px 16px;margin-top:12px}
.show-all .t{flex:1}
.show-all .t>b{display:block;font-size:16px;font-weight:620;color:var(--accent-ink)}
.show-all .t>span{display:block;font-size:13px;color:var(--ink-3);margin-top:2px}

/* contract */
.nav{display:flex;align-items:center;justify-content:space-between;margin:6px 0 14px}
.nav .id{font-size:15px;font-weight:600;color:var(--ink-3)}
.person{display:flex;align-items:center;gap:12px}
.ava{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-size:19px;font-weight:700;color:var(--negative-ink);flex:none}
.person .t{flex:1;min-width:0}
.person h1{margin:0;font-size:25px;line-height:1.1;font-weight:680;letter-spacing:-.025em}
.person .t .chip{margin-top:6px}
.note-line{text-wrap:pretty;display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--ink-3);margin:12px 2px 16px}
.hero{padding:18px 16px 16px}
.hero .top{display:flex;justify-content:space-between;align-items:baseline}
.hero .top>span{font-size:15px;color:var(--ink-2);font-weight:550}
.hero .big{font-size:52px;line-height:1.08;font-weight:680;letter-spacing:-.035em;margin:6px 0 4px}
.tube{display:flex;gap:4px;height:46px;margin-top:16px;padding:4px;border-radius:18px;background:rgba(255,255,255,.35);box-shadow:inset 0 1px 3px rgba(15,70,130,.18),inset 0 -1px 0 rgba(255,255,255,.9)}
.seg-t{border-radius:13px;display:grid;place-items:center;position:relative}
.seg-t.paid{background:var(--liquid);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.seg-t.late{background:linear-gradient(180deg,rgba(232,92,84,.2),rgba(190,58,51,.28));color:var(--negative-ink);box-shadow:inset 0 0 0 1.5px rgba(190,58,51,.55)}
.seg-t.next{background:rgba(255,255,255,.55);color:var(--ink-3);box-shadow:inset 0 0 0 1.5px rgba(21,112,168,.25)}
.tube-x{display:flex;gap:4px;padding:0 4px;margin-top:6px}
.tube-x>span{font-size:12px;color:var(--ink-3);text-align:center}
.next-line{display:flex;align-items:center;gap:10px;margin-top:14px;padding-top:14px;position:relative;font-size:14px;color:var(--ink-2)}
.next-line::before{content:"";position:absolute;left:0;right:0;top:0;height:1px;background:rgba(80,130,180,.16)}
.next-line .t{flex:1}
.next-line>b{color:var(--ink);font-weight:620}
.overdue{padding:16px;margin-top:12px}
.overdue .top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.overdue .top div>b{display:block;font-size:17px;font-weight:650;color:var(--negative-ink)}
.overdue .top div>span{display:block;font-size:14px;color:#7E3A35;margin-top:2px}
.overdue .top .num{font-size:30px;font-weight:680;letter-spacing:-.025em;color:var(--negative-ink)}
.overdue .acts{flex-direction:column;gap:8px}
.overdue .acts .btn{flex:none}
.wa{color:#14804F}
.mark-card{padding:15px 16px;margin-top:12px}
.mark-card .q{font-size:16px;font-weight:550;margin:10px 0 4px;color:var(--ink)}
.mark-card .by{font-size:13px;color:var(--ink-3)}
.mark-card .lnk{display:flex;gap:18px;margin-top:12px;font-size:15px;font-weight:600;color:var(--accent-ink)}
.goods{display:flex;align-items:center;gap:12px;padding:12px 14px;margin-top:12px}
.goods .t{flex:1}
.goods .t>b{display:block;font-size:16px;font-weight:620}
.goods .t>span{display:block;font-size:13px;color:var(--ink-3);margin-top:2px}
.tl{padding:6px 0}
.tl-r{display:flex;align-items:center;gap:14px;padding:12px 16px;position:relative}
.tl-r .node{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;position:relative;z-index:1;font-size:14px;font-weight:700}
.tl-r .node.paid{background:var(--liquid);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.tl-r .node.late{background:#FBE3E1;color:var(--negative-ink);box-shadow:inset 0 0 0 1.5px rgba(190,58,51,.5)}
.tl-r .node.next{background:rgba(255,255,255,.85);color:var(--accent-ink);box-shadow:inset 0 0 0 1.5px rgba(21,112,168,.4)}
.tl-r:not(:last-child)::after{content:"";position:absolute;left:32px;top:46px;bottom:-12px;width:2px;background:rgba(21,112,168,.18)}
.tl-r .t{flex:1;min-width:0}
.tl-r .t>b{display:block;font-size:16px;font-weight:620}
.tl-r .t>span{display:block;font-size:13px;color:var(--ink-3);margin-top:1px}
.tl-r .amt{font-size:16px;font-weight:640}
.tl-r.cur{background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,.2));}
.pay-r{display:flex;align-items:center;gap:12px;padding:13px 16px;position:relative}
.pay-r + .pay-r::before{content:"";position:absolute;left:66px;right:16px;top:0;height:1px;background:rgba(80,130,180,.15)}
.pay-r .t{flex:1;min-width:0}
.pay-r .t>b{display:block;font-size:16px;font-weight:620}
.pay-r .t>span{display:block;font-size:13px;color:var(--ink-3);margin-top:1px}
.pay-r .amt{font-size:16px;font-weight:640}

/* more: control-centre */
.store{display:flex;align-items:center;gap:12px;padding:12px 14px 12px 12px}
.store .ava{width:50px;height:50px;font-size:17px;color:var(--accent-ink)}
.store .t{flex:1}
.store .t>b{display:block;font-size:18px;font-weight:650;letter-spacing:-.01em}
.store .t>span{display:block;font-size:14px;color:var(--ink-3)}
.cc{display:grid;grid-template-columns:1fr 1fr;gap:var(--gap);margin-top:12px}
.big-act{grid-column:span 2;height:108px;border-radius:var(--r-widget);padding:16px 18px;display:flex;align-items:center;gap:16px}
.big-act .orb{width:60px;height:60px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 0 0 1px rgba(255,255,255,.18)}
.big-act div>b{display:block;font-size:21px;font-weight:680;letter-spacing:-.02em}
.big-act div>span{display:block;font-size:14px;color:#DDF0FF;margin-top:3px}
.half-act{height:116px;padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between}
.half-act .orb{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:var(--accent-ink)}
.half-act>b{font-size:17px;font-weight:650;letter-spacing:-.01em;line-height:1.15}
.mod{padding:14px 10px 14px;margin-top:12px}
.mod h3{margin:0 0 12px 8px;font-size:14px;font-weight:600;color:var(--ink-3)}
.mod-g{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 4px}
.mod-g.two{grid-template-columns:repeat(2,1fr)}
.mod-g.one{grid-template-columns:1fr}
.app-i{display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;font-size:13px;font-weight:550;color:var(--ink-2);position:relative;line-height:1.2}
.app-i .orb{width:54px;height:54px;border-radius:50%;display:grid;place-items:center;color:var(--accent-ink)}
.app-i.on .orb{color:#fff}
.app-i .badge{top:-3px;left:calc(50% + 14px)}
.mods2{display:grid;grid-template-columns:1fr 1fr;gap:var(--gap)}
.logout{display:flex;align-items:center;justify-content:center;gap:9px;height:54px;margin-top:20px;font-size:16px;font-weight:650;color:var(--negative-ink);border-radius:999px}

@media (prefers-reduced-transparency:reduce){
  .glass,.chip-glass,.tabs{background:#F7FBFF;backdrop-filter:none;-webkit-backdrop-filter:none}
  .island{background:#0B2238;backdrop-filter:none;-webkit-backdrop-filter:none}
}
`;

// displacement lens for the dock and island: edges bend what is behind, the centre stays clear
const mapSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='100' viewBox='0 0 200 100' preserveAspectRatio='none'><defs><linearGradient id='x' x1='0' x2='1' y1='0' y2='0'><stop offset='0' stop-color='rgb(255,0,0)'/><stop offset='.14' stop-color='rgb(128,0,0)'/><stop offset='.86' stop-color='rgb(128,0,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient><linearGradient id='y' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='rgb(0,255,0)'/><stop offset='.3' stop-color='rgb(0,128,0)'/><stop offset='.7' stop-color='rgb(0,128,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient></defs><rect width='200' height='100' fill='url(#x)'/><rect width='200' height='100' fill='url(#y)' style='mix-blend-mode:screen'/></svg>`;
const LENS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="lens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
<feImage href="data:image/png;base64,${fs.readFileSync(`${HERE}/lensmap.png`).toString('base64')}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>
<feGaussianBlur in="SourceGraphic" stdDeviation="0.016 0.06" edgeMode="duplicate" result="bl"/><feDisplacementMap in="bl" in2="map" scale="0.3" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" type="saturate" values="1.8"/></filter></svg>`;

// living background: soft blue pools down the page
function scene(h, seed = 0) {
  const pools = [
    ['#7CC4FF', 0.55, 420], ['#A6E4F5', 0.6, 380], ['#9DB6FF', 0.38, 360], ['#5AA9F0', 0.32, 340], ['#C8E8FF', 0.8, 300],
  ];
  const out = [];
  let i = seed;
  for (let y = -160; y < h + 200; y += 260) {
    const [c, a, s] = pools[i % pools.length];
    const x = [-140, 170, -60, 210, 40][i % 5];
    out.push(`<i class="blob" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:radial-gradient(circle,${hexA(c, a)} 0%,${hexA(c, a * 0.45)} 38%,${hexA(c, 0)} 70%)"></i>`);
    i++;
  }
  // a stronger pool right behind the dock so the glass has something to bend
  out.push(`<i class="blob" style="left:120px;bottom:-200px;width:380px;height:380px;background:radial-gradient(circle,${hexA('#5AA9F0', 0.55)} 0%,${hexA('#7CC4FF', 0.25)} 40%,${hexA('#7CC4FF', 0)} 70%)"></i>`);
  out.push(`<i class="blob" style="left:-120px;bottom:-160px;width:300px;height:300px;background:radial-gradient(circle,${hexA('#A6E4F5', 0.7)} 0%,${hexA('#A6E4F5', 0)} 70%)"></i>`);
  return `<div class="scene">${out.join('')}</div>`;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

const sysIcons = `<span class="sys"><svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.1-1.2A10.3 10.3 0 0 0 8 .6C5.3.6 2.8 1.6.9 3.4L2 4.6a8.7 8.7 0 0 1 6-2.4Zm0 3.3c1.4 0 2.7.5 3.7 1.4l1.1-1.2A7 7 0 0 0 8 3.9a7 7 0 0 0-4.8 1.8l1.1 1.2c1-.9 2.3-1.4 3.7-1.4Zm0 3.2c-.6 0-1.1.2-1.5.6L8 11l1.5-1.7A2.2 2.2 0 0 0 8 8.7Z"/></svg>
<svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.5" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="9" rx="2" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity=".45"/></svg></span>`;

const statusBar = (island) => `<div class="status"><span class="num">9:41</span>${sysIcons}</div>${island}`;

const compactIsland = (av, name, sum) =>
  `<div class="island compact" aria-label="Следующий платёж: ${name}, ${fmt(sum)} рублей"><span class="i-av">${av}</span><span class="i-dot"></span><span class="i-sum num">${fmt(sum)}${NB}₽</span></div>`;

const dock = (active) => {
  const t = (k, icon, label, badge = '') =>
    `<a class="tab${active === k ? ' on' : ''}">${ic(icon, 23)}<span>${label}</span>${badge}</a>`;
  return `<div class="edge-fade"></div><nav class="dock"><div class="tabs glass">${t('today', 'calendar', 'Сегодня')}${t('apps', 'inbox', 'Заявки', '<b class="badge">2</b>')}${t('clients', 'users', 'Клиенты')}${t('more', 'grid', 'Ещё')}</div>
<a class="fab liquid" aria-label="Принять платёж">${ic('wallet', 22)}<span>Принять</span></a></nav>`;
};

const page = (title, body, h) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=390,initial-scale=1">
<title>${title} — Капля</title><style>${CSS}</style></head><body>${LENS}${scene(h)}${body}</body></html>`;

// ---------- 1. Today ----------
const wave = (fill1, fill2) => `<svg viewBox="0 0 358 28" preserveAspectRatio="none" aria-hidden="true">
<path d="M0 12 C 40 4, 80 4, 120 11 S 200 20, 240 12 S 320 2, 358 10 L358 28 L0 28Z" fill="${fill2}"/>
<path d="M0 16 C 50 8, 90 10, 130 16 S 210 24, 250 16 S 320 8, 358 15 L358 28 L0 28Z" fill="${fill1}"/>
<path d="M0 16 C 50 8, 90 10, 130 16 S 210 24, 250 16 S 320 8, 358 15" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.4"/></svg>`;

const debtors = [
  ['Зарема Е.', 'Apple iPhone 15', 40, 15000, 'hot'],
  ['Магомед Б.', 'Холодильник Side‑by‑Side', 20, 20200, 'warm'],
  ['Хадижат М.', 'Наушники Apple AirPods', 15, 3900, 'warm'],
  ['Беслан Ц.', 'Из тетради', 10, 6000, 'warm'],
  ['Фатима П.', 'Пылесос Samsung', 10, 2200, 'warm'],
];

const today = () => {
  const vesselH = 262;
  const level = 114303 / 134503; // 0.85
  const waterH = Math.round(vesselH * level) + 14; // + wave crest area
  const rows = debtors.map(([n, p, d, s, cls]) => `<div class="row"><div class="who"><b>${n}</b><span>${p}</span></div><div class="end"><span class="amt">${rub(s)}</span><span class="days ${cls}">просрочка ${d}${NB}дн.</span></div><a class="call chip-glass" aria-label="Позвонить: ${n}">${ic('phone', 18)}</a></div>`).join('');
  return page('Сегодня', `
${statusBar(`<div class="island wide" aria-label="Ждём платёж сегодня">
  <div class="i-row"><span class="i-av lg">ИК</span>
    <div class="i-txt"><b>Котиев Ислам</b><span>Холодильник Side‑by‑Side</span></div>
    <div class="i-amt"><b class="num">${fmt(20200)}${NB}₽</b><span>ждём сегодня</span></div></div>
  <div class="i-actions"><a class="i-btn ghost" aria-label="Позвонить">${ic('phone', 19)}</a><a class="i-btn ghost" aria-label="Написать">${ic('chat', 19)}</a><a class="i-btn go">${ic('wallet', 19)}Принять ${fmt(20200)}${NB}₽</a></div>
</div>`).replace('<div class="status">', '<div class="status" style="visibility:hidden">')}
<main style="padding-top:96px">
  <header class="head"><div><h1>Сегодня</h1><p>воскресенье, 15 ноября</p></div></header>
  <section class="bento">
    <article class="glass vessel span2" aria-label="Пришло сегодня">
      <div class="band"><span>План <b class="num">${fmt(134503)}${NB}₽</b></span><span class="wait">ждём ещё ${rub(20200)}</span></div>
      <div class="mark"></div>
      <div class="water" style="height:${waterH}px">${wave('#1A71B0', 'rgba(124,196,255,.55)')}<div class="body"></div></div>
      <i class="bub" style="right:34px;bottom:120px;width:14px;height:14px"></i>
      <i class="bub" style="right:62px;bottom:84px;width:8px;height:8px"></i>
      <i class="bub" style="right:24px;bottom:58px;width:10px;height:10px"></i>
      <i class="bub" style="right:96px;bottom:150px;width:6px;height:6px"></i>
      <div class="in"><div class="lab">Пришло сегодня</div>
        <div class="big sm-rub">${rub(114303)}</div>
        <div class="vr"><span>16 платежей · 1 сторно</span><a class="tag-l">Касса ${ic('chevR', 15)}</a></div></div>
    </article>

    <article class="glass w od" style="grid-row:span 2">
      <div class="w-t"><span class="l">${ic('alert', 16)}Просрочено</span>${ic('chevR', 18)}</div>
      <div class="w-v sm-rub">${rub(47300)}</div>
      <div class="w-s">5 клиентов</div>
      <div class="stack"><i style="flex:32;background:linear-gradient(90deg,#E26C64,#D9574F)"></i><i style="flex:15;background:#A82E28"></i></div>
      <div class="leg"><div style="--c:#D9574F"><span>8–30 дней</span><b class="num">32${NB}тыс${NB}₽</b></div><div style="--c:#A82E28"><span>31–90 дней</span><b class="num">15${NB}тыс${NB}₽</b></div></div>
      <a class="btn sec chip-glass od-btn">Напомнить всем</a>
    </article>
    <article class="glass w">
      <div class="w-t"><span>Придёт за неделю</span></div>
      <div class="w-v sm-rub" style="font-size:24px">${rub(61500)}</div>
      <div class="mini-bars"><i class="on" style="height:100%"></i><i style="height:94%"></i><i style="height:48%"></i><i style="height:56%"></i></div>
      <div class="mini-x"><span>15</span><span>22</span><span>29</span><span>6</span></div>
    </article>
    <article class="glass w">
      <div class="w-t"><span class="l">Касса</span>${ic('chevR', 18)}</div>
      <div class="w-v" style="font-size:24px">16 <span style="font-size:15px;font-weight:550;color:var(--ink-2);letter-spacing:0">платежей</span></div>
      <div class="staff"><div><span>Ибрагим</span><b class="num">130${NB}тыс${NB}₽</b></div><div><span>Хадижат</span><b class="num">${fmt(3000)}${NB}₽</b></div></div>
    </article>

    <article class="glass span2" style="padding-bottom:6px">
      <div class="lst-h"><h2>С кого начинать</h2><span class="meta">5 · ${rub(47300)} ${ic('sort', 18, '')}</span></div>
      ${rows}
    </article>

    <article class="glass strip span2">
      <div class="t"><span>Остаток · 22 рассрочки</span><b class="sm-rub">${rub(1284600)}</b></div>
      <a class="pill chip-glass">${ic('chart', 18)}Отчёты</a>
    </article>
  </section>
</main>
${dock('today')}`, 1400);
};

// ---------- 2. Applications ----------
const apps = () => page('Заявки', `
${statusBar(compactIsland('ИК', 'Ислам К.', 20200))}
<main>
  <header class="head"><div><h1>Заявки</h1><p>С витрины и по телефону</p></div></header>
  <nav class="seg glass" style="margin-bottom:16px"><a class="on">Новые <em>2</em></a><a>Все</a></nav>

  <article class="glass app">
    <div class="app-top"><span class="tile chip-glass">${ic('tv', 24)}</span>
      <div><h3>Телевизор LG 55″ 4K Smart TV</h3><div class="when">13 ноября в 09:33</div></div></div>
    <div class="eq chip-glass">
      <div class="c"><span>Цена</span><b class="sm-rub">${rub(54990)}</b></div>
      <span class="arrow">${ic('chevR', 20)}</span>
      <div class="c" style="text-align:right"><span>В месяц, 12 мес.</span><b class="sm-rub" style="color:var(--accent-ink)">${rub(4583)}</b></div>
    </div>
    <div class="terms"><span class="chip new">${ic('clock', 14)}Новая</span><span class="chip mute">без взноса</span><span class="chip mute">12 платежей</span><a class="chip chip-glass" style="color:var(--accent-ink)">${ic('check', 14)}Связались</a></div>
    <div class="buyer"><div class="t"><b>Покупатель с витрины</b><span class="num">+7 (938) 000-01-02</span></div>
      <a class="call chip-glass" aria-label="Позвонить">${ic('phone', 18)}</a><a class="call chip-glass" aria-label="Написать">${ic('chat', 18)}</a></div>
    <div class="acts"><a class="btn sec chip-glass">${ic('x', 18)}Отказать</a><a class="btn liquid">${ic('check', 19)}Одобрить</a></div>
  </article>

  <article class="glass app">
    <div class="app-top"><span class="tile chip-glass">${ic('snow', 24)}</span>
      <div><h3>Без товара: подобрать</h3><div class="when">12 ноября в 09:33</div></div></div>
    <div class="quote">«Ищу кондиционер до${NB}40${NB}000${NB}₽»</div>
    <div class="terms"><span class="chip new">${ic('clock', 14)}Новая</span><span class="chip mute">срок обсудим</span><span class="chip mute">без взноса</span><a class="chip chip-glass" style="color:var(--accent-ink)">${ic('check', 14)}Связались</a></div>
    <div class="buyer"><div class="t"><b>Покупатель с витрины</b><span class="num">+7 (938) 000-01-04</span></div>
      <a class="call chip-glass" aria-label="Позвонить">${ic('phone', 18)}</a><a class="call chip-glass" aria-label="Написать">${ic('chat', 18)}</a></div>
    <div class="acts"><a class="btn sec chip-glass">${ic('x', 18)}Отказать</a><a class="btn liquid">Подобрать товар</a></div>
  </article>
  <p class="foot">Одобренная заявка становится черновиком рассрочки.</p>
</main>
${dock('apps')}`, 1100);

// ---------- 3. Clients ----------
const overdueRows = [
  ['Евлоева Зарема', 'Apple iPhone 15', 'smartphone', 15000, 40, 45000, 25],
  ['Белхароев Магомед', 'Холодильник Side‑by‑Side', 'fridge', 20200, 20, 120950, 8],
  ['Мутальева Хадижат', 'Наушники Apple AirPods', 'headphones', 3900, 15, 23174, 18],
  ['Цечоев Беслан', 'Из тетради', 'box', 6000, 10, 12000, 45],
  ['Плиева Фатима', 'Пылесос Samsung', 'box', 2200, 10, 13094, 30],
];
const schedRows = [
  ['Яндиев Хасан', 'Samsung Galaxy S24', 'smartphone', 75590, '15 дек.', 6],
  ['Мальсагова Лейла', 'Пылесос Dyson V12', 'box', 55430, '15 дек.', 8],
  ['Яндиев Хасан', 'Стиральная машина LG', 'washer', 22190, '15 дек.', 6],
  ['Дзейтов Ахмед', 'Xiaomi Redmi Note 13', 'smartphone', 22166, '15 дек.', 7],
  ['Хамхоева Залина', 'Наушники Apple AirPods', 'headphones', 19274, '16 дек.', 12],
  ['Галаев Руслан', 'Стиральная машина', 'washer', 22054, '15 февр.', 22],
];
const clients = () => page('Клиенты', `
${statusBar(compactIsland('ИК', 'Ислам К.', 20200))}
<main>
  <header class="head"><div><h1>Клиенты</h1></div><a class="pill liquid" style="color:#fff">${ic('plus', 18)}Новая</a></header>
  <nav class="seg glass"><a class="on">Рассрочки <em>22</em></a><a>Все клиенты</a></nav>
  <div class="search glass" style="margin-top:12px">${ic('search', 19)}<span>№, ФИО, телефон, паспорт</span><a class="call chip-glass" aria-label="Фильтры">${ic('sliders', 18)}</a></div>
  <div class="filters"><a class="on liquid">Все <em>22</em></a><a class="chip-glass" style="color:var(--negative-ink)">Должны <em>5</em></a><a class="chip-glass">Сегодня <em>1</em></a><a class="chip-glass">Ждут <em>3</em></a></div>

  <article class="glass strip" style="margin-top:14px">
    <div class="t"><span>Остаток по всем клиентам</span><b class="sm-rub">${rub(1284600)}</b></div>
    <div style="text-align:right"><span style="display:block;font-size:13px;color:var(--ink-3)">из них должны</span><b class="sm-rub" style="font-size:18px;color:var(--negative-ink)">${rub(47300)}</b></div>
  </article>

  <div class="sec-h"><h2>Должны</h2><span>5 · сначала самые долгие</span></div>
  <article class="glass rose grp">${overdueRows.map(([n, p, icn, due, d, left, paid]) => `
    <div class="c-row"><span class="c-ic chip-glass red">${ic(icn, 20)}</span>
      <div class="c-mid"><b>${n}</b><span>${p}</span>
        <div class="st"><span class="chip red">${ic('alert', 14)}${fmt(due)}${NB}₽ · ${d}${NB}дн.</span></div>
        <div class="prog red"><i style="width:${paid}%"></i></div></div>
      <div class="c-end"><b>${rub(left)}</b><span>остаток</span></div></div>`).join('')}
  </article>

  <div class="sec-h"><h2>Ждём сегодня</h2><span>1</span></div>
  <article class="glass grp">
    <div class="c-row"><span class="c-ic chip-glass">${ic('fridge', 20)}</span>
      <div class="c-mid"><b>Котиев Ислам</b><span>Холодильник Side‑by‑Side</span>
        <div class="st"><span class="chip new">${ic('clock', 14)}${fmt(20200)}${NB}₽ сегодня</span></div>
        <div class="prog"><i style="width:4%"></i></div></div>
      <div class="c-end"><b>${rub(120950)}</b><span>остаток</span></div></div>
  </article>

  <div class="sec-h"><h2>Платят по графику</h2><span>6</span></div>
  <article class="glass grp">${schedRows.map(([n, p, icn, left, next, paid]) => `
    <div class="c-row"><span class="c-ic chip-glass">${ic(icn, 20)}</span>
      <div class="c-mid"><b>${n}</b><span>${p}</span>
        <div class="prog"><i style="width:${paid}%"></i></div></div>
      <div class="c-end"><b>${rub(left)}</b><span>след. ${next}</span></div></div>`).join('')}
  </article>

  <a class="glass show-all"><div class="t"><b>Показать все 22</b><span>Ещё 10: ждут подтверждения, черновики, закрытые</span></div><span style="color:var(--accent-ink)">${ic('chevR', 20)}</span></a>
</main>
${dock('clients')}`, 2600);

// ---------- 4. Contract ----------
const contract = () => page('Договор Т-000017', `
${statusBar(compactIsland('ЦБ', 'Беслан Ц.', 6000))}
<main>
  <div class="nav"><a class="circle chip-glass" aria-label="Назад">${ic('chevL', 22)}</a><span class="id num">Т-000017</span><a class="circle chip-glass" aria-label="Ещё">${ic('more', 22)}</a></div>
  <div class="person"><span class="ava chip-glass">ЦБ</span>
    <div class="t"><h1>Цечоев Беслан</h1><span class="chip red">Платит тяжело</span></div>
    <a class="call chip-glass" aria-label="Позвонить" style="width:44px;height:44px">${ic('phone', 19)}</a></div>
  <div class="note-line">${ic('info', 16)}<span>Перенесена из тетради — в историю и рейтинг не идёт</span></div>

  <article class="glass hero">
    <div class="top"><span>Осталось</span><span>из <b class="num" style="color:var(--ink)">${fmt(22000)}${NB}₽</b></span></div>
    <div class="big sm-rub">${rub(12000)}</div>
    <div style="font-size:14px;color:var(--ink-3)">Взнос ${fmt(4000)}${NB}₽ + 3 платежа по ${fmt(6000)}${NB}₽</div>
    <div class="tube"><span class="seg-t paid" style="flex:4">${ic('check', 18)}</span><span class="seg-t paid" style="flex:6">${ic('check', 18)}</span><span class="seg-t late" style="flex:6">${ic('alert', 18)}</span><span class="seg-t next" style="flex:6"><span style="font-size:14px;font-weight:650">3</span></span></div>
    <div class="tube-x"><span style="flex:4">взнос</span><span style="flex:6">октябрь</span><span style="flex:6;color:var(--negative-ink);font-weight:600">ноябрь</span><span style="flex:6">декабрь</span></div>
  </article>

  <article class="glass rose overdue">
    <div class="top"><div><b>Ноябрь просрочен</b><span>на 10 дней, с 5 ноября</span></div><span class="num sm-rub">${fmt(6000)}<span class="rub">${NB}₽</span></span></div>
    <div class="acts"><a class="btn liquid">${ic('wallet', 19)}Принять ${fmt(6000)}${NB}₽</a><a class="btn sec chip-glass"><span class="wa">${ic('chatDots', 19)}</span>Напомнить в WhatsApp</a></div>
  </article>

  <article class="glass mark-card">
    <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:15px;font-weight:620">Отметка просрочки</span><span class="chip amber">Трудности</span></div>
    <div class="q">«Задержали зарплату, обещал до 20-го»</div>
    <div class="by">Ибрагим Мальсагов · 15 ноября</div>
    <div class="lnk"><a>Изменить отметку</a><a style="color:var(--ink-3)">Снять</a></div>
  </article>

  <a class="glass goods"><span class="tile chip-glass" style="width:44px;height:44px;border-radius:14px">${ic('box', 21)}</span><div class="t"><b>Товары</b><span>Взял 6 сентября</span></div><span class="chip ok">${ic('check', 14)}Действует</span></a>

  <nav class="seg glass" style="margin-top:20px"><a class="on">Платежи <em>1</em></a><a>Товар и условия</a><a>Клиент</a></nav>

  <div class="sec-h"><h2>График</h2><span>3-й из 3 — последний</span></div>
  <article class="glass tl">
    <div class="tl-r"><span class="node paid">${ic('check', 16)}</span><div class="t"><b>Взнос</b><span>при оформлении, 6 сентября</span></div><span class="amt">${rub(4000)}</span></div>
    <div class="tl-r"><span class="node paid">${ic('check', 16)}</span><div class="t"><b>6 октября</b><span style="color:var(--warn-ink)">оплачен с опозданием 40 дн.</span></div><span class="amt">${rub(6000)}</span></div>
    <div class="tl-r"><span class="node late">${ic('alert', 16)}</span><div class="t"><b style="color:var(--negative-ink)">5 ноября</b><span style="color:var(--negative-ink)">просрочка 10 дн.</span></div><span class="amt">${rub(6000)}</span></div>
    <div class="tl-r"><span class="node next">3</span><div class="t"><b>5 декабря</b><span>ждём оплату</span></div><span class="amt">${rub(6000)}</span></div>
  </article>

  <div class="sec-h"><h2>Принятые деньги</h2><span>${fmt(10000)}${NB}₽</span></div>
  <article class="glass">
    <div class="pay-r"><span class="c-ic chip-glass">${ic('smartphone', 19)}</span><div class="t"><b>15 ноября</b><span>Перевод по номеру, Ибрагим М.</span></div><span class="amt">${rub(6000)}</span><a class="call" aria-label="Сторно" style="width:32px;color:var(--ink-3)">${ic('more', 20)}</a></div>
    <div class="pay-r"><span class="c-ic chip-glass">${ic('cash', 19)}</span><div class="t"><b>Первый взнос</b><span>Наличные, Ибрагим М.</span></div><span class="amt">${rub(4000)}</span><a class="call" aria-label="Сторно" style="width:32px;color:var(--ink-3)">${ic('more', 20)}</a></div>
  </article>
</main>
${dock('clients')}`, 2400);

// ---------- 5. More ----------
const more = () => {
  const item = (icon, label, extra = '', on = false) =>
    `<a class="app-i${on ? ' on' : ''}"><span class="orb ${on ? 'liquid' : 'chip-glass'}">${ic(icon, 23)}</span>${label}${extra}</a>`;
  return page('Ещё', `
${statusBar(compactIsland('ИК', 'Ислам К.', 20200))}
<main>
  <header class="head"><div><h1>Ещё</h1></div></header>
  <a class="glass store"><span class="ava chip-glass">ЭН</span><div class="t"><b>Электроника Назрань</b><span>Владелец</span></div><span style="color:var(--ink-3)">${ic('chevR', 20)}</span></a>

  <div class="cc">
    <a class="big-act liquid"><span class="orb">${ic('filePlus', 28)}</span><div><b>Новая рассрочка</b><span>Оформить у прилавка</span></div></a>
    <a class="glass half-act"><span class="orb chip-glass">${ic('wallet', 22)}</span><b>Принять платёж</b></a>
    <a class="glass half-act"><span class="orb chip-glass">${ic('userPlus', 22)}</span><b>Новый клиент</b></a>
  </div>

  <section class="glass mod"><h3>Главное</h3><div class="mod-g">
    ${item('calendar', 'Сегодня')}${item('inbox', 'Заявки', '<b class="badge">2</b>')}${item('users', 'Клиенты')}${item('box', 'Товары')}</div></section>
  <section class="glass mod"><h3>Деньги</h3><div class="mod-g">
    ${item('receipt', 'Касса')}${item('calc', 'Калькулятор')}${item('chart', 'Отчёты')}</div></section>
  <div class="mods2">
    <section class="glass mod"><h3>Настройки</h3><div class="mod-g two">${item('tag', 'Варианты<br>рассрочки')}${item('badge', 'Сотрудники')}</div></section>
    <section class="glass mod"><h3>Магазин</h3><div class="mod-g one">${item('pin', 'WhatsApp<br>и город')}</div></section>
  </div>
  <a class="glass logout">${ic('logout', 19)}Выйти</a>
  <p class="foot">Демо: все имена и суммы выдуманные</p>
</main>
${dock('more')}`, 1300);
};

const screens = { '1-today': today, '2-applications': apps, '3-clients': clients, '4-contract': contract, '5-more': more };
for (const [n, f] of Object.entries(screens)) fs.writeFileSync(`${OUT}/${n}.html`, f());
console.log('built', Object.keys(screens).join(', '));
