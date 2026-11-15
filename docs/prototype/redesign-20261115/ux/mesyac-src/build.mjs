// Variant B «Деньги месяца» (mesyac): UX rework of the «Ночной сейф» wallet design.
// Generates 5 standalone HTML screens into /tmp/redesign-out2/wallet/.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux/mesyac';
mkdirSync(OUT, { recursive: true });

// ---------- helpers ----------
const NB = ' '; // narrow no-break space for thousands
const rub = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + ' ₽';
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB);

const P = (d) => d.map((x) => (x.startsWith('<') ? x : `<path d="${x}"/>`)).join('');
const svg = (inner, size = 22, sw = 1.6) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const I = {
  today: P(['<rect x="3" y="4.5" width="18" height="16.5" rx="3"/>', 'M8 2.5v4', 'M16 2.5v4', 'M3 10h18', '<circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>']),
  inbox: P(['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z']),
  cards: P(['<rect x="3" y="9" width="18" height="12" rx="2.5"/>', 'M5 6h14', 'M7.5 3h9', 'M3 13.5h18']),
  grid: P(['<rect x="3.5" y="3.5" width="7" height="7" rx="2"/>', '<rect x="13.5" y="3.5" width="7" height="7" rx="2"/>', '<rect x="3.5" y="13.5" width="7" height="7" rx="2"/>', '<rect x="13.5" y="13.5" width="7" height="7" rx="2"/>']),
  ruble: P(['M8.5 20V4.5h5a3.75 3.75 0 0 1 0 7.5H6.5', 'M6.5 16h8']),
  phone: P(['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z']),
  chat: P(['M7.9 20A9 9 0 1 0 4 16.1L2 22Z']),
  search: P(['<circle cx="11" cy="11" r="7.5"/>', 'm21 21-4.3-4.3']),
  check: P(['M20 6 9 17l-5-5']),
  chevR: P(['m9 18 6-6-6-6']),
  back: P(['m12 19-7-7 7-7', 'M19 12H5']),
  more: P(['<circle cx="5" cy="12" r="1.3" fill="currentColor"/>', '<circle cx="12" cy="12" r="1.3" fill="currentColor"/>', '<circle cx="19" cy="12" r="1.3" fill="currentColor"/>']),
  plus: P(['M5 12h14', 'M12 5v14']),
  x: P(['M18 6 6 18', 'm6 6 12 12']),
  alert: P(['M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01']),
  clock: P(['<circle cx="12" cy="12" r="9"/>', 'M12 7v5l3 2']),
  userPlus: P(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', '<circle cx="9" cy="7" r="4"/>', 'M19 8v6', 'M22 11h-6']),
  filePlus: P(['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M12 18v-6', 'M9 15h6']),
  wallet: P(['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4']),
  calc: P(['<rect x="4" y="2" width="16" height="20" rx="2.5"/>', 'M8 6h8', 'M16 14v4', 'M8 10h.01', 'M12 10h.01', 'M16 10h.01', 'M8 14h.01', 'M12 14h.01', 'M8 18h.01', 'M12 18h.01']),
  chart: P(['M3 3v18h18', 'M18 17V9', 'M13 17V5', 'M8 17v-3']),
  box: P(['M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z', 'M12 22V12', 'm3.3 7 7.7 4.73a2 2 0 0 0 2 0L20.7 7']),
  users: P(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', '<circle cx="9" cy="7" r="4"/>', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75']),
  percent: P(['M19 5 5 19', '<circle cx="6.5" cy="6.5" r="2.5"/>', '<circle cx="17.5" cy="17.5" r="2.5"/>']),
  sliders: P(['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M2 14h4', 'M10 8h4', 'M18 16h4']),
  shield: P(['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z']),
  pen: P(['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z']),
};
const ic = (name, size, sw) => svg(I[name], size, sw);

// ---------- styles ----------
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Geologica:wght@200..700&display=swap');
:root{
  --bg:#0b0b0d; --s1:#141518; --s2:#1b1c20; --line:rgba(255,255,255,.07);
  --tx:#eeeae2; --tx2:#a9a49a; --tx3:#8c877d;
  --brass:#dcbb82; --brass2:#c39f63; --sage:#93c9a5; --coral:#f2917f; --amber:#e8b964;
  --r:16px;
}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg)}
body{width:390px;min-height:844px;font-family:'Geologica',system-ui,sans-serif;color:var(--tx);
  background:radial-gradient(130% 48% at 85% -8%,rgba(220,187,130,.10),transparent 62%),var(--bg);
  -webkit-font-smoothing:antialiased;font-size:15px;line-height:1.35;padding-bottom:16px;
  font-variant-numeric:tabular-nums}
::selection{background:rgba(220,187,130,.32);color:#fff}
:focus-visible{outline:2px solid var(--brass);outline-offset:3px}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.page{padding:0 16px}
.num{font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap}
.cur{color:var(--tx2);font-weight:300}

/* header */
.top{display:flex;align-items:flex-end;justify-content:space-between;padding:26px 4px 18px}
.top h1{font-size:30px;line-height:1.1;font-weight:500;letter-spacing:-.025em}
.top .sub{margin-top:6px;color:var(--tx2);font-size:14px}
.monogram{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;letter-spacing:.02em;
  color:#1c160c;background:linear-gradient(145deg,#ead1a3,#b8925a);box-shadow:0 4px 12px -4px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.45)}
.iconbtn{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);color:var(--tx)}

/* section heads */
.sh{display:flex;align-items:baseline;justify-content:space-between;padding:30px 4px 12px}
.sh h2{font-size:19px;font-weight:500;letter-spacing:-.015em}
.sh .meta{color:var(--tx2);font-size:14px}
.sh .meta b{color:var(--tx);font-weight:500}
.sh .meta b.coral{color:var(--coral)}

/* buttons */
.btn{height:48px;border-radius:14px;font-weight:500;font-size:15px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 18px;white-space:nowrap}
.btn-brass{background:linear-gradient(180deg,#e6c890,#c9a466);color:#1b140a;box-shadow:0 8px 18px -8px rgba(220,187,130,.55),inset 0 1px 0 rgba(255,255,255,.45)}
.btn-glass{background:rgba(255,255,255,.08);color:var(--tx)}
.btn-line{background:transparent;color:var(--tx);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}
.btn svg{flex:none}

/* chips */
.chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;font-size:12.5px;font-weight:500;white-space:nowrap}
.chip.coral{background:rgba(242,145,127,.14);color:#f6a798}
.chip.amber{background:rgba(232,185,100,.13);color:#efc57a}
.chip.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.chip.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.chip.mute{background:rgba(255,255,255,.07);color:var(--tx2)}

/* wallet cards */
.stack{position:relative}
.wcard{position:relative;border-radius:var(--r);padding:14px 16px 16px;overflow:hidden;
  box-shadow:0 -10px 22px -10px rgba(0,0,0,.75),0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.09)}
.wcard::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(110% 70% at 100% 0%,rgba(255,255,255,.07),transparent 55%)}
.wcard>*{position:relative}
.wcard.peek{height:132px;margin-bottom:-72px}
.m-phone{background:linear-gradient(155deg,#212c3d 0%,#161d29 55%,#11161f 100%)}
.m-furn{background:linear-gradient(155deg,#272b21 0%,#1a1d16 55%,#141611 100%)}
.m-appl{background:linear-gradient(155deg,#2a2631 0%,#1c1922 55%,#16141a 100%)}
.m-late{background:linear-gradient(155deg,#3d1c1e 0%,#271314 55%,#1c0f10 100%);
  box-shadow:0 -10px 22px -10px rgba(0,0,0,.8),0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.38)}
.m-late .t2,.m-late .lbl{color:#cfb2ad}
.band{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.band .n{font-size:15.5px;font-weight:500;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band .p{font-size:13px;color:var(--tx2);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band .l{min-width:0}
.band .r{text-align:right;flex:none}
.band .a{font-size:15.5px;font-weight:500}
.band .d{font-size:13px;color:var(--tx2);margin-top:3px}
.m-late .band .p,.m-late .band .d{color:#cfb2ad}
.coral{color:var(--coral)}
.t2{color:var(--tx2)}

.ticks{display:flex;gap:4px}
.ticks i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.13)}
.ticks i.paid{background:var(--sage)}
.ticks i.now{background:var(--brass)}
.ticks i.late{background:var(--coral)}

/* dock */
.dockwrap{position:sticky;bottom:14px;z-index:40;display:flex;gap:8px;padding:0 16px;margin-top:32px}
.dock{flex:1;height:66px;border-radius:22px;display:flex;padding:6px;
  background:rgba(26,27,31,.88);backdrop-filter:blur(18px) saturate(1.3);-webkit-backdrop-filter:blur(18px) saturate(1.3);
  box-shadow:0 14px 30px -10px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.08)}
.dock a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-radius:16px;color:var(--tx2);font-size:11px;font-weight:500;position:relative}
.dock a.on{color:var(--tx);background:rgba(220,187,130,.11)}
.dock a.on svg{color:var(--brass)}
.dock .badge{position:absolute;top:6px;left:calc(50% + 6px);min-width:17px;height:17px;border-radius:9px;padding:0 5px;background:var(--brass);color:#1b140a;font-size:10.5px;font-weight:600;display:grid;place-items:center}
.paybtn{width:78px;height:66px;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:600;
  background:linear-gradient(170deg,#e9cc95,#c39f63);color:#1b140a;box-shadow:0 14px 26px -12px rgba(220,187,130,.6),0 10px 24px -10px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.5)}
`;


// =====================================================================
// DATA MODEL. Every number on every screen is computed from this model,
// so totals, "N-й из M", remainders and month sums always agree.
// =====================================================================
const TODAY = '2026-11-15';
// The brief fixes the day as Saturday 15 November; weekday names follow it.
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const D = (s) => new Date(s + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const days = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const wd = (s) => WD[(((6 + days(TODAY, s)) % 7) + 7) % 7];
const dm = (s) => `${D(s).getUTCDate()} ${MG[D(s).getUTCMonth()]}`;
const dms = (s) => `${D(s).getUTCDate()} ${MS[D(s).getUTCMonth()]}`;
const dueDate = (start, day, k) => { const s = D(start); return iso(new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + k, day))); };
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const pays = (n) => `${n} ${plural(n, 'платёж', 'платежа', 'платежей')}`;
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const inNov = (s) => s >= '2026-11-01' && s <= '2026-11-30';
const inDec = (s) => s >= '2026-12-01' && s <= '2026-12-31';

// [id, name, item, card, price, down, months, start (взнос), due day, paid dates in order]
// A paid entry is 'YYYY-MM-DD' or {d, t, how, by}.
const RAW = [
  ['Т-000031', 'Зарема Буружева', 'iPhone 15, 128 ГБ', 'm-phone', 79990, 10000, 6, '2026-08-06', 6, ['2026-09-08']],
  ['Т-000022', 'Магомед Белхароев', 'Холодильник Haier Side-by-Side', 'm-appl', 109900, 9900, 8, '2026-06-26', 26, ['2026-07-26', '2026-08-30', '2026-10-02']],
  ['Т-000025', 'Хадижат Мутальева', 'AirPods Pro 2', 'm-phone', 24990, 4990, 6, '2026-07-01', 1, ['2026-08-01', '2026-09-01', '2026-10-04']],
  ['Т-000017', 'Беслан Цечоев', 'Диван угловой «Верона»', 'm-furn', 48000, 12000, 6, '2026-09-06', 5,
    [{ d: '2026-10-09', how: 'перевод на карту', by: 'Ибрагим, продавец' }]],
  ['Т-000024', 'Фатима Плиева', 'Пылесос Samsung Jet 75', 'm-appl', 32990, 6590, 6, '2026-07-05', 5, ['2026-08-05', '2026-09-05', '2026-10-05']],

  ['Т-000033', 'Ислам Котиев', 'Холодильник Samsung RS62', 'm-appl', 144000, 24000, 10, '2026-08-15', 15, ['2026-09-19', '2026-10-15']],
  ['Т-000020', 'Руслан Галаев', 'Стиральная машина LG', 'm-appl', 21000, 3000, 6, '2026-06-15', 15, ['2026-07-15', '2026-08-18', '2026-09-15', '2026-10-15']],
  ['Т-000018', 'Ваха Оздоев', 'Телевизор Samsung 55″', 'm-phone', 54990, 9990, 6, '2026-05-20', 20, ['2026-06-20', '2026-07-20', '2026-08-27', '2026-09-20', '2026-10-20']],
  ['Т-000016', 'Мадина Ахильгова', 'Samsung Galaxy S24, 256 ГБ', 'm-phone', 89990, 9990, 8, '2026-04-18', 18, ['2026-05-18', '2026-06-25', '2026-07-18', '2026-08-18', '2026-09-22', '2026-10-18']],

  ['Т-000036', 'Хава Аушева', 'Диван-кровать «Милан»', 'm-furn', 46600, 5000, 8, '2026-09-15', 15, ['2026-10-15', { d: '2026-11-15', t: '10:05', how: 'наличные', by: 'Ибрагим, продавец' }]],
  ['Т-000041', 'Хасан Яндиев', 'Ноутбук ASUS VivoBook 16', 'm-phone', 69990, 10000, 6, '2026-11-02', 2, []],
  ['Т-000029', 'Лейла Цороева', 'Пылесос Dyson V12', 'm-appl', 59990, 9990, 5, '2026-08-08', 8, ['2026-09-08', '2026-10-08', '2026-11-08']],
  ['Т-000027', 'Аминат Костоева', 'Шкаф-купе «Лофт», 2,4 м', 'm-furn', 52000, 10000, 6, '2026-07-20', 20, ['2026-08-20', '2026-09-20', '2026-10-20']],
  ['Т-000035', 'Залина Хамхоева', 'Apple Watch SE', 'm-phone', 29990, 5990, 6, '2026-09-16', 16, ['2026-10-16']],
  ['Т-000012', 'Тамара Барахоева', 'Кухонный гарнитур «Сканди»', 'm-furn', 120000, 30000, 10, '2026-03-04', 4, ['2026-04-04', '2026-05-04', '2026-06-04', '2026-07-04', '2026-08-04', '2026-09-04', '2026-10-04', '2026-11-04']],
  ['Т-000023', 'Муса Куштов', 'Телевизор LG 65″', 'm-phone', 89990, 20000, 6, '2026-06-27', 27, ['2026-07-27', '2026-08-27', '2026-09-27', '2026-10-27']],
  ['Т-000038', 'Петимат Дзаурова', 'Посудомоечная машина Bosch', 'm-appl', 42990, 7990, 5, '2026-10-03', 3, ['2026-11-03']],
  ['Т-000028', 'Рукият Гандалоева', 'Кровать «Сон» с матрасом', 'm-furn', 38000, 8000, 6, '2026-08-12', 12, ['2026-09-12', '2026-10-12', '2026-11-12']],
  ['Т-000021', 'Висита Мержоева', 'Холодильник Liebherr', 'm-appl', 98000, 20000, 6, '2026-07-07', 7, ['2026-08-07', '2026-09-07', '2026-10-07', '2026-11-07']],
  ['Т-000034', 'Магомед Тумгоев', 'iPhone 16, 128 ГБ', 'm-phone', 99990, 20000, 6, '2026-09-09', 9, ['2026-10-09', '2026-11-09']],
  ['Т-000039', 'Зелимхан Арапиев', 'Диван «Честер» и кресло', 'm-furn', 74000, 14000, 4, '2026-10-21', 21, []],
  ['Т-000037', 'Аза Мамилова', 'Телевизор Xiaomi 50″', 'm-phone', 39990, 6000, 3, '2026-09-23', 23, ['2026-10-23']],
  ['Т-000032', 'Лема Хаутиев', 'MacBook Air 13, M3', 'm-phone', 119990, 20000, 6, '2026-09-14', 14, ['2026-10-14', '2026-11-14']],
  ['Т-000019', 'Ахмед Гагиев', 'Кондиционер Haier', 'm-appl', 44000, 8000, 6, '2026-05-10', 10, ['2026-06-10', '2026-07-10', '2026-08-10', '2026-09-10', '2026-10-10', '2026-11-10']],
];

// Payment split: round the monthly sum up to 100 ₽, the last payment takes the rest. The price never grows.
const split = (total, n) => { const m = Math.ceil(total / n / 100) * 100; return { m, last: total - m * (n - 1) }; };
const schedule = (total, n) => { const { m, last } = split(total, n); return Array.from({ length: n }, (_, i) => (i === n - 1 ? last : m)); };

function makeContracts(extraToday = {}) {
  return RAW.map(([id, name, item, mat, price, down, n, start, day, paidRaw]) => {
    const paid = paidRaw.map((p) => (typeof p === 'string' ? { d: p } : p));
    if (extraToday[id]) paid.push({ d: TODAY, t: extraToday[id] });
    const amts = schedule(price - down, n);
    const inst = amts.map((amt, i) => ({ k: i + 1, due: dueDate(start, day, i + 1), amt, paid: paid[i] || null }));
    const unpaid = inst.filter((x) => !x.paid);
    const overdue = unpaid.filter((x) => x.due < TODAY);
    const lates = inst.filter((x) => x.paid && x.paid.d > x.due).map((x) => days(x.due, x.paid.d));
    const c = {
      id, name, item, mat, price, down, n, start, day, inst, amts,
      remaining: sum(unpaid, (x) => x.amt),
      paidTotal: down + sum(inst.filter((x) => x.paid), (x) => x.amt),
      overdueAmt: sum(overdue, (x) => x.amt),
      overdueDays: overdue.length ? days(overdue[0].due, TODAY) : 0,
      dueToday: unpaid.find((x) => x.due === TODAY) || null,
      paidToday: inst.find((x) => x.paid && x.paid.d === TODAY) || null,
      next: unpaid[0] || null,
      lateCount: lates.length, maxLate: Math.max(0, ...lates),
    };
    c.group = unpaid.length === 0 ? 'closed' : overdue.length ? 'risk' : lates.length ? 'late' : 'ok';
    console.assert(c.paidTotal + c.remaining === price, 'price check ' + id);
    return c;
  });
}

function calc(state = 'day') {
  const extra = state === 'calm' ? { 'Т-000033': '14:30', 'Т-000020': '16:05' } : {};
  const cs = makeContracts(extra);
  const active = cs.filter((c) => c.group !== 'closed');
  const G = (g) => cs.filter((c) => c.group === g);
  const risk = G('risk').sort((a, b) => b.overdueDays - a.overdueDays || b.overdueAmt - a.overdueAmt);
  const late = G('late'), ok = G('ok'), closed = G('closed');
  // Money received in November: scheduled payments (взносы of new contracts are counted separately).
  const novPaid = cs.flatMap((c) => c.inst.filter((x) => x.paid && inNov(x.paid.d)).map((x) => ({ c, x })));
  const novDown = cs.filter((c) => inNov(c.start));
  // Still waiting in November: unpaid payments due today…30 Nov from contracts without overdue.
  const novWait = cs.filter((c) => c.group !== 'risk').flatMap((c) => c.inst.filter((x) => !x.paid && inNov(x.due) && x.due >= TODAY).map((x) => ({ c, x })));
  const today = cs.flatMap((c) => c.inst.filter((x) => x.due === TODAY).map((x) => ({ c, x })));
  const cal = Array.from({ length: 7 }, (_, i) => {
    const d = iso(new Date(D(TODAY).getTime() + (i + 1) * 864e5));
    return { d, items: active.flatMap((c) => c.inst.filter((x) => x.due === d && !x.paid).map((x) => ({ c, x }))) };
  });
  const dec = (g) => sum(cs.filter((c) => c.group === g).flatMap((c) => c.inst.filter((x) => inDec(x.due))), (x) => x.amt);
  const decClosing = active.filter((c) => inDec(c.inst[c.n - 1].due));
  const weeks = [[1, 7], [8, 14], [15, 21], [22, 30]].map(([a, b]) => {
    const inW = (s) => inNov(s) && D(s).getUTCDate() >= a && D(s).getUTCDate() <= b;
    return { a, b, paid: sum(novPaid.filter((p) => inW(p.x.paid.d)), (p) => p.x.amt), wait: sum(novWait.filter((p) => inW(p.x.due)), (p) => p.x.amt) };
  });
  const r = {
    cs, active, risk, late, ok, closed, novPaid, novDown, novWait, today, cal, weeks, decClosing,
    paid: sum(novPaid, (p) => p.x.amt), wait: sum(novWait, (p) => p.x.amt),
    riskLeft: sum(risk, (c) => c.remaining), overdue: sum(risk, (c) => c.overdueAmt),
    U: sum(active, (c) => c.remaining),
    todayPlan: sum(today, (t) => t.x.amt), todayPaid: sum(today.filter((t) => t.x.paid), (t) => t.x.amt),
    calSum: sum(cal, (d) => sum(d.items, (i) => i.x.amt)), calCount: sum(cal, (d) => d.items.length),
    decOk: dec('ok'), decLate: dec('late'), decRisk: dec('risk'),
    left: (g) => sum(cs.filter((c) => c.group === g), (c) => c.remaining),
  };
  r.back = r.paid + r.wait;
  r.decWait = r.decOk + r.decLate;
  return r;
}

// Applications and contracts waiting for a signature (goods are still in the shop).
const APPS = [
  { who: 'Аслан Нальгиев', t: 'сегодня, 10:42', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12,
    tone: 'sage', hist: 'Закрыл 2 рассрочки, ни разу не опоздал', now: 'Сейчас ничего не должен', other: null },
  { who: 'Ваха Оздоев', t: 'вчера, 18:30', item: 'Холодильник LG GA-B509', price: 58900, down: 8900, n: 10,
    tone: 'amber', other: 'Т-000018' },
  { who: 'Хадижат Мутальева', t: 'вчера, 16:05', item: 'Телевизор Samsung 43″', price: 34990, down: 0, n: 6,
    tone: 'coral', other: 'Т-000025' },
];
const PENDING = [
  { name: 'Адам Газиков', item: 'Samsung Galaxy S24', price: 79990, down: 10000, n: 8, st: 'подписал · ждём взнос', s2: 'ждёт взнос', act: 'Принять взнос', when: '13 нояб.' },
  { name: 'Марьям Оздоева', item: 'Холодильник Bosch', price: 89990, down: 15000, n: 10, st: 'ссылка на подпись с 14 нояб.', s2: 'ждёт подписи', act: 'Напомнить', when: '14 нояб.' },
  { name: 'Хеда Точиева', item: 'Redmi Note 13', price: 23990, down: 0, n: 4, st: 'ссылка на подпись с 13 нояб.', s2: 'ждёт подписи', act: 'Напомнить', when: '13 нояб.' },
];

// =====================================================================
// LAYOUT HELPERS
// =====================================================================
const dock = (active, badge = APPS.length) => {
  const items = [
    ['today', 'Ноябрь', '1-month.html'],
    ['inbox', 'Заявки', '2-applications.html'],
    ['cards', 'Договоры', '3-contracts.html'],
    ['grid', 'Ещё', '5-more.html'],
  ];
  return `<nav class="dockwrap" aria-label="Разделы"><div class="dock">${items
    .map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(k, 22)}${k === 'inbox' && badge ? `<span class="badge">${badge}</span>` : ''}<span>${l}</span></a>`)
    .join('')}</div><button class="paybtn" aria-label="Принять платёж">${ic('ruble', 22, 1.9)}<span>Принять</span></button></nav>`;
};
const page = (title, css, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b0b0d"><title>${title}</title>
<style>${CSS}${EXTRA}${css}</style></head><body>${body}</body></html>`;
const fem = (n) => n.split(' ')[1].endsWith('а');
const sfx = (n) => (fem(n) ? 'а' : '');
const initials = (n) => n.split(' ').map((w) => w[0]).join('').slice(0, 2);
const short = (n) => { const [a, b] = n.split(' '); return `${a} ${b[0]}.`; };
const pct = (a, b) => `${((a / b) * 100).toFixed(2)}%`;
const big = (n, cls = '') => `<span class="num ${cls}">${num(n)}<span class="cur">₽</span></span>`;

// Shared extra styles for this variant (same palette, fonts and cards as «Ночной сейф»).
const EXTRA = `
.gold{position:relative;border-radius:20px;padding:18px 18px 16px;overflow:hidden;color:#20180c;
  background:radial-gradient(120% 90% at 100% 0%,rgba(255,250,235,.55),transparent 50%),linear-gradient(150deg,#ecd3a4 0%,#cfae74 45%,#a98552 100%);
  box-shadow:0 30px 50px -24px rgba(0,0,0,.95),0 10px 30px -18px rgba(220,187,130,.35),inset 0 1px 0 rgba(255,255,255,.6)}
.gold .row{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:#4a3a20}
.gold .row b{font-weight:600;color:#20180c}
.gold .gbig{font-size:52px;line-height:1;font-weight:300;letter-spacing:-.03em;margin:12px 0 16px}
.gold .gbig .cur{font-size:28px;margin-left:6px;color:#5a4626;font-weight:300}
.gbar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:rgba(60,40,10,.14);gap:2px}
.gbar i{display:block;height:100%}
.gbar .a{background:#3a2a12}
.gbar .b{background:rgba(58,42,18,.34)}
.gleg{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
.gleg .k{font-size:12.5px;color:#5a4626;display:flex;align-items:center;gap:6px}
.gleg .v{font-size:18px;font-weight:500;margin-top:3px}
.gleg .c{font-size:12.5px;color:#5a4626;margin-top:1px}
.sw{width:9px;height:9px;border-radius:3px;display:inline-block;flex:none}
.sw.a{background:#3a2a12}.sw.b{background:rgba(58,42,18,.34)}
.grisk{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:16px;padding:12px 14px;border-radius:14px;background:rgba(122,32,22,.12);box-shadow:inset 0 0 0 1px rgba(122,32,22,.18)}
.grisk .k{font-size:12.5px;color:#6b3a2a}
.grisk .v{font-size:20px;font-weight:500;color:#7d2416;margin:2px 0 1px}
.grisk .r{text-align:right;flex:none}
.grisk .v2{font-size:16px;font-weight:500;color:#7d2416;margin-top:2px}
.gnote{font-size:12.5px;color:#4a3a20;margin-top:10px;line-height:1.4}

.list{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.lr{display:flex;align-items:center;gap:12px;padding:12px 14px 12px 16px}
.lr+.lr{border-top:1px solid var(--line)}
.lr .l{flex:1;min-width:0}
.lr .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lr .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lr .r{text-align:right;flex:none}
.lr .a{font-size:15px;font-weight:500}
.lr .s{font-size:12.5px;color:var(--tx2);margin-top:2px}
.st{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:12px;font-weight:600}
.st.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.st.wait{box-shadow:inset 0 0 0 1.5px var(--brass);color:var(--brass)}
.st.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.st.mute{background:rgba(255,255,255,.07);color:var(--tx2)}
.mini{height:34px;padding:0 12px;border-radius:11px;font-size:13.5px;font-weight:500;display:inline-flex;align-items:center;gap:6px}
.mini.brass{background:linear-gradient(180deg,#e6c890,#c9a466);color:#1b140a}
.mini.glass{background:rgba(255,255,255,.08)}
.sage{color:var(--sage)} .amber{color:var(--amber)}
.dotm{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;vertical-align:1px}
`;

// =====================================================================
// 1. MONTH (main) and 6. CALM STATE
// =====================================================================
const monthCSS = `
.cal{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.cr{display:grid;grid-template-columns:44px 1fr auto;gap:12px;align-items:center;padding:10px 16px;min-height:50px}
.cr+.cr{border-top:1px solid var(--line)}
.cr .dt{font-size:12px;color:var(--tx2);line-height:1.1}
.cr .dt b{display:block;font-size:17px;color:var(--tx);font-weight:500}
.cr .who{font-size:14px;min-width:0}
.cr .who div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cr .who .w2{font-size:12.5px;color:var(--tx2);margin-top:1px}
.cr .a{font-size:15px;font-weight:500;text-align:right}
.cr.empty .dt b,.cr.empty .who{color:var(--tx3)}
.cr.we .dt{color:var(--tx3)}
.calsum{display:flex;justify-content:space-between;padding:11px 16px 12px;border-top:1px solid var(--line);font-size:13.5px;color:var(--tx2)}
.calsum b{color:var(--tx);font-weight:500}
.dec{margin-top:0}
.dec .top2{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.dec .dbig{font-size:34px;font-weight:300;letter-spacing:-.025em;line-height:1;margin:14px 0 4px}
.dec .dbig .cur{font-size:21px;margin-left:4px}
.dec .dsub{font-size:13px;color:var(--tx2);margin-bottom:14px}
.dbar{display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px}
.dbar i{display:block;height:100%}
.dleg{margin-top:12px}
.dleg div{display:flex;justify-content:space-between;font-size:13.5px;padding:5px 0;color:var(--tx2)}
.dleg div b{color:var(--tx);font-weight:500}
.dnote{font-size:12.5px;color:var(--tx3);margin-top:10px;line-height:1.4}
.calm{display:flex;gap:14px;align-items:center;border-radius:var(--r);padding:18px 16px;background:linear-gradient(170deg,#152019,#111613);box-shadow:inset 0 1px 0 rgba(147,201,165,.22)}
.calm .ok{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(147,201,165,.16);color:var(--sage)}
.calm .t{font-size:17px;font-weight:500}
.calm .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.state{margin:2px 4px 14px;font-size:12.5px;color:var(--tx3)}
`;

function monthCard(m) {
  return `<section class="gold" aria-label="Деньги ноября">
    <div class="row"><span>Вернётся в ноябре</span><span>до 30 ноября</span></div>
    <div class="gbig num">${num(m.back)}<span class="cur">₽</span></div>
    <div class="gbar" role="img" aria-label="пришло ${m.paid}, ещё ждём ${m.wait}"><i class="a" style="width:${pct(m.paid, m.back)}"></i><i class="b" style="width:${pct(m.wait, m.back)}"></i></div>
    <div class="gleg">
      <div><div class="k"><span class="sw a"></span>Пришло</div><div class="v num">${rub(m.paid)}</div><div class="c">${pays(m.novPaid.length)}</div></div>
      <div><div class="k"><span class="sw b"></span>Ещё ждём</div><div class="v num">${rub(m.wait)}</div><div class="c">${pays(m.novWait.length)}</div></div>
    </div>
    <a class="grisk" href="3-contracts.html">
      <div><div class="k">Под риском</div><div class="v num">${rub(m.riskLeft)}</div><div class="k">весь остаток ${m.risk.length} договоров с просрочкой</div></div>
      <div class="r"><div class="k">просрочено сейчас</div><div class="v2 num">${rub(m.overdue)}</div></div>
    </a>
    <p class="gnote">Должников в «вернётся» не считаем. Отдадут просроченное — придёт на ${rub(m.overdue)} больше.</p>
  </section>`;
}

function todayRows(m) {
  return m.today.map(({ c, x }) => {
    const done = !!x.paid;
    const of = `${x.k}-й из ${c.n}`;
    return `<a class="lr" href="4-contract.html"><span class="st ${done ? 'ok' : 'wait'}">${done ? ic('check', 15, 2.2) : initials(c.name)}</span>
      <span class="l"><div class="n">${c.name}</div><div class="p">${done ? `заплатил${sfx(c.name)} в ${x.paid.t}` : 'напомнили в 11:20'}</div></span>
      <span class="r"><div class="a num ${done ? 'sage' : ''}">${rub(x.amt)}</div><div class="s">${of}</div></span>
      ${done ? '' : `<button class="mini brass" style="padding:0 10px" aria-label="Принять ${rub(x.amt)}">${ic('ruble', 17, 1.9)}</button>`}</a>`;
  }).join('');
}

function calendar(m) {
  return `<section class="cal" aria-label="Ближайшие 7 дней">${m.cal.map(({ d, items }) => {
    const w = wd(d), we = w === 'сб' || w === 'вс';
    if (!items.length) return `<div class="cr empty${we ? ' we' : ''}"><div class="dt">${w}<b>${D(d).getUTCDate()}</b></div><div class="who">—</div><div></div></div>`;
    const names = items.map(({ c, x }) => {
      const note = x.k === c.n ? 'последний платёж' : c.group === 'late' ? `<span class="amber">опаздывал${sfx(c.name)}, ${c.lateCount} ${plural(c.lateCount, 'раз', 'раза', 'раз')}</span>` : c.item;
      return items.length > 1 ? `<div>${short(c.name)} · <span class="t2">${rub(x.amt)}</span></div>` : `<div>${c.name}</div><div class="w2">${note}</div>`;
    }).join('');
    return `<div class="cr${we ? ' we' : ''}"><div class="dt">${w}<b>${D(d).getUTCDate()}</b></div><div class="who">${names}</div><div class="a num">${rub(sum(items, (i) => i.x.amt))}</div></div>`;
  }).join('')}<div class="calsum"><span>16–22 ноября · ${pays(m.calCount)}</span><b class="num">${rub(m.calSum)}</b></div></section>`;
}

function decCard(m) {
  const tot = m.decWait + m.decRisk;
  return `<article class="wcard m-phone dec" aria-label="Декабрь, прогноз">
    <div class="top2"><span>Декабрь · прогноз</span><span>по графикам</span></div>
    <div class="dbig num">${num(m.decWait)}<span class="cur">₽</span></div>
    <div class="dsub">ждём от тех, кто платит без просрочки</div>
    <div class="dbar" role="img" aria-label="вовремя ${m.decOk}, с опозданием ${m.decLate}, от должников ${m.decRisk}">
      <i style="width:${pct(m.decOk, tot)};background:var(--sage)"></i><i style="width:${pct(m.decLate, tot)};background:var(--amber)"></i><i style="width:${pct(m.decRisk, tot)};background:repeating-linear-gradient(135deg,rgba(242,145,127,.7) 0 3px,rgba(242,145,127,.25) 3px 6px)"></i></div>
    <div class="dleg">
      <div><span><span class="dotm" style="background:var(--sage)"></span>Платят вовремя</span><b class="num">${rub(m.decOk)}</b></div>
      <div><span><span class="dotm" style="background:var(--amber)"></span>Платят с опозданием</span><b class="num">${rub(m.decLate)}</b></div>
      <div><span><span class="dotm" style="background:var(--coral)"></span>От должников, может не прийти</span><b class="num coral">${rub(m.decRisk)}</b></div>
    </div>
    <p class="dnote">Новые договоры в прогноз не входят. В декабре закроются ${m.decClosing.length} договора: ${m.decClosing.map((c) => c.name).join(', ')}.</p>
  </article>`;
}

const M = calc('day');
const MC = calc('calm');

const month = page('Ноябрь', monthCSS, `
<main class="page">
  <header class="top">
    <div><h1>Ноябрь</h1><div class="sub">суббота, 15 ноября</div></div>
    <a class="monogram" href="5-more.html" aria-label="Магазин">ЭН</a>
  </header>
  ${monthCard(M)}

  <div class="sh"><h2>Сегодня</h2><span class="meta">пришло <b class="num">${rub(M.todayPaid)}</b> из <span class="num">${rub(M.todayPlan)}</span></span></div>
  <section class="list">${todayRows(M)}</section>

  <div class="sh"><h2>Ближайшие 7 дней</h2><span class="meta">ждём <b class="num">${rub(M.calSum)}</b></span></div>
  ${calendar(M)}

  <div class="sh"><h2>Дальше</h2></div>
  ${decCard(M)}
</main>
${dock('today')}
`);

const tomorrow = MC.cal[0].items[0];
const calm = page('Ноябрь, вечер', monthCSS, `
<main class="page">
  <header class="top">
    <div><h1>Ноябрь</h1><div class="sub">суббота, 15 ноября · 19:10</div></div>
    <a class="monogram" href="5-more.html" aria-label="Магазин">ЭН</a>
  </header>
  <p class="state">Тот же день вечером: все, кто должен был сегодня, заплатили.</p>
  ${monthCard(MC)}

  <div class="sh"><h2>Сегодня</h2><span class="meta"><b class="num sage">${rub(MC.todayPaid)}</b></span></div>
  <section class="calm">
    <span class="ok">${ic('check', 22, 2.2)}</span>
    <div><div class="t">Сегодня все заплатили</div><div class="p">${MC.today.length} из ${MC.today.length} · напоминать некому</div></div>
  </section>
  <section class="list" style="margin-top:10px">${todayRows(MC)}</section>

  <div class="sh"><h2>Завтра</h2><span class="meta">${wd(tomorrow.x.due)}, 16 ноября</span></div>
  <section class="list"><div class="lr"><span class="st mute">${initials(tomorrow.c.name)}</span><span class="l"><div class="n">${tomorrow.c.name}</div><div class="p">${tomorrow.c.item} · ${tomorrow.x.k}-й из ${tomorrow.c.n}</div></span><span class="r"><div class="a num">${rub(tomorrow.x.amt)}</div></span></div></section>
</main>
${dock('today')}
`);

// =====================================================================
// 2. APPLICATIONS
// =====================================================================
const appsCSS = `
.seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--s1);margin-bottom:6px}
.seg a{flex:1;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--tx2)}
.seg a.on{background:var(--s2);color:var(--tx);box-shadow:0 2px 8px -2px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07)}
.seg .c{font-size:12.5px;color:var(--brass)}
.app{position:relative;border-radius:var(--r);padding:16px;margin-top:12px;
  background:radial-gradient(100% 70% at 100% 0%,rgba(220,187,130,.08),transparent 55%),linear-gradient(170deg,#1a1b1f,#131417);
  box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(220,187,130,.22)}
.app.warn{box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(242,145,127,.38)}
.app .who{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--tx2)}
.app .who b{color:var(--tx);font-weight:500;font-size:15px}
.app h3{font-size:18px;font-weight:500;letter-spacing:-.015em;margin-top:8px;line-height:1.2}
.app .pr{font-size:13px;color:var(--tx2);margin-top:4px}
.give{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.give .k{font-size:12.5px;color:var(--tx2);margin-bottom:5px}
.give .v{font-size:30px;font-weight:300;letter-spacing:-.025em;line-height:1}
.give .v .cur{font-size:19px;margin-left:3px}
.give .mo{text-align:right}
.give .mo .v2{font-size:17px;font-weight:500;color:var(--brass)}
.give .mo .k2{font-size:12.5px;color:var(--tx2);margin-top:3px}
.plan{font-size:12.5px;color:var(--tx3);margin-top:7px}
.cust{margin-top:14px;border-radius:12px;padding:11px 12px;background:rgba(255,255,255,.04);font-size:13.5px}
.cust .h{display:flex;align-items:center;gap:8px;font-weight:500}
.cust .h i{width:8px;height:8px;border-radius:50%;flex:none}
.cust .t{color:var(--tx2);margin-top:4px;line-height:1.4}
.cust.coral{background:rgba(242,145,127,.08);box-shadow:inset 0 0 0 1px rgba(242,145,127,.18)}
.eff{margin-top:10px;font-size:13.5px}
.eff div{display:flex;justify-content:space-between;gap:10px;padding:5px 2px;color:var(--tx2)}
.eff b{color:var(--tx);font-weight:500}
.acts3{display:grid;grid-template-columns:48px 1fr 1.3fr;gap:8px;margin-top:14px}
.acts3 .btn{padding:0}
.confirm{margin-top:14px;border-radius:14px;padding:14px;background:rgba(220,187,130,.08);box-shadow:inset 0 0 0 1px rgba(220,187,130,.3)}
.confirm .q{font-size:15px;line-height:1.4}
.confirm .q b{font-weight:600;color:var(--brass)}
.confirm .s{font-size:13px;color:var(--tx2);margin-top:6px;line-height:1.4}
.confirm .two{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-top:12px}
.tag{font-size:11.5px;letter-spacing:.08em;color:var(--brass);text-transform:uppercase;margin-bottom:8px}
`;

function appCard(a, i) {
  const give = a.price - a.down;
  const { m, last } = split(give, a.n);
  const other = a.other ? M.cs.find((c) => c.id === a.other) : null;
  const isRisk = other && other.group === 'risk';
  let cust;
  if (!other) cust = `<div class="cust"><div class="h"><i style="background:var(--sage)"></i>${a.hist}</div><div class="t">${a.now}</div></div>`;
  else if (isRisk) cust = `<div class="cust coral"><div class="h coral"><i style="background:var(--coral)"></i>Сейчас просрочено ${rub(other.overdueAmt)} · ${other.overdueDays} дн.</div><div class="t">${other.item}: осталось ${rub(other.remaining)}, платёж ${rub(other.amts[0])} не внесён с ${dms(other.inst.find((x) => !x.paid).due)}</div></div>`;
  else {
    const lastInst = other.inst[other.n - 1];
    cust = `<div class="cust"><div class="h"><i style="background:var(--amber)"></i>${other.lateCount === 1 ? `Один раз опоздал на ${other.maxLate} дн.` : `Опаздывал ${other.lateCount} раза`}</div><div class="t">${other.item}: осталось ${rub(other.remaining)}, последний платёж ${dm(lastInst.due)}. С декабря будет платить только ${rub(m)} в месяц.</div></div>`;
  }
  const riskAfter = isRisk ? M.riskLeft + give : M.riskLeft;
  const eff = `<div class="eff">
    <div><span>Под риском</span>${isRisk ? `<b class="num coral">${rub(M.riskLeft)} → ${rub(riskAfter)}</b>` : `<span>не изменится</span>`}</div>
    <div><span>У покупателей</span><b class="num">+${rub(give)} → ${rub(M.U + give)}</b></div>
    ${other ? `<div><span>${isRisk ? 'В месяц по двум договорам' : 'В месяц с декабря'}</span><b class="num">${rub(isRisk ? other.amts[0] + m : m)}</b></div>` : ''}
  </div>`;
  const acts = i === 0
    ? `<div class="confirm"><div class="tag">после «Одобрить»</div><p class="q">Отдаём товар на <b class="num">${rub(give)}</b>?</p><p class="s">Аслан внесёт ${rub(a.down)} при подписи, потом ${a.n - 1} × ${rub(m)} и последний ${rub(last)}.</p>
       <div class="two"><button class="btn btn-glass">Назад</button><button class="btn btn-brass">${ic('check', 18, 2)}Да, одобрить</button></div></div>`
    : `<div class="acts3"><button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button><button class="btn btn-line">Отклонить</button><button class="btn ${isRisk ? 'btn-glass' : 'btn-brass'}">${ic('check', 18, 2)}Одобрить…</button></div>`;
  return `<article class="app${isRisk ? ' warn' : ''}">
    <div class="who"><b>${a.who}</b><span>${a.t}</span></div>
    <h3>${a.item}</h3>
    <div class="pr num">цена ${rub(a.price)} · ${a.down ? `взнос ${rub(a.down)}` : 'без взноса'}</div>
    <div class="give">
      <div><div class="k">Отдаём товаром</div><div class="v num">${num(give)}<span class="cur">₽</span></div></div>
      <div class="mo"><div class="v2 num">${rub(m)}</div><div class="k2">в месяц · ${a.n} мес.</div></div>
    </div>
    <div class="plan num">${a.n - 1} × ${rub(m)}${last !== m ? ` и последний ${rub(last)}` : ''} = ${rub(give)}</div>
    ${cust}${eff}${isRisk ? `<p class="plan" style="color:var(--tx2)">Лучше сначала попросить внести просрочку ${rub(other.overdueAmt)}.</p>` : ''}
    ${acts}
  </article>`;
}

const applications = page('Заявки', appsCSS, `
<main class="page">
  <header class="top"><div><h1>Заявки</h1><div class="sub">с витрины и из WhatsApp</div></div></header>
  <nav class="seg"><a class="on" href="#">Новые <span class="c">${APPS.length}</span></a><a href="#">Решённые</a></nav>
  ${APPS.map(appCard).join('')}

  <div class="sh"><h2>Решены на неделе</h2><span class="meta">4</span></div>
  <section class="list">
    ${PENDING.map((p) => `<a class="lr" href="3-contracts.html"><span class="st ok">${ic('check', 15, 2.2)}</span><span class="l"><div class="n">${p.name}</div><div class="p">${p.item} · ${p.s2}</div></span><span class="r"><div class="s">${p.when}</div></span></a>`).join('')}
    <div class="lr"><span class="st mute">${ic('x', 15, 2.2)}</span><span class="l"><div class="n">Ахмед Дзейтов</div><div class="p">Телевизор LG 55″ · отказ</div></span><span class="r"><div class="s">12 нояб.</div></span></div>
  </section>
</main>
${dock('inbox')}
`);

// =====================================================================
// 3. CONTRACTS grouped by risk
// =====================================================================
const contractsCSS = `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2)}
.sum b{color:var(--tx);font-weight:500}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.sh .meta .sub2{display:block;text-align:right;font-size:12.5px;color:var(--tx3);margin-top:2px}
.sh.tight{padding-top:28px}
.late{border-radius:var(--r);background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.late .lr+.lr{border-top-color:rgba(242,145,127,.10)}
.late .lr .p{color:#c4aaa5}
.late .lr .s{color:var(--coral)}
.more{display:flex;align-items:center;justify-content:space-between;gap:6px;height:48px;margin-top:12px;padding:0 16px;border-radius:14px;color:var(--tx2);font-size:14px;font-weight:500;background:rgba(255,255,255,.04)}
.more b{color:var(--tx);font-weight:500}
.riskline{display:flex;justify-content:space-between;padding:11px 16px 13px;border-top:1px solid rgba(242,145,127,.12);font-size:13.5px;color:#c4aaa5}
.riskline b{color:var(--coral);font-weight:500}
`;

const band = (c, a, d, p, last) => `<article class="wcard ${last ? '' : 'peek '}${c.mat}"><a class="band" href="4-contract.html"><div class="l"><div class="n">${c.name}</div><div class="p">${p || c.item}</div></div><div class="r"><div class="a num">${a}</div><div class="d">${d}</div></div></a></article>`;
const nextTxt = (c) => (c.next.due === TODAY ? `сегодня ${rub(c.next.amt)}` : `${dms(c.next.due)} · ${rub(c.next.amt)}`);
const okSorted = [...M.ok].sort((a, b) => (a.next.due < b.next.due ? -1 : 1));
const okShown = okSorted.slice(0, 6), okHidden = okSorted.slice(6);

const contracts = page('Договоры', contractsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Договоры</h1></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">${M.active.length} у покупателей · осталось <b class="num">${rub(M.U)}</b></p>
  <label class="search">${ic('search', 19)}<span>Имя, телефон или номер договора</span></label>

  <div class="sh"><h2>Ждут подписи</h2><span class="meta">товар ещё в магазине</span></div>
  <section class="list">
    ${PENDING.map((p) => `<div class="lr"><span class="l"><div class="n">${p.name}</div><div class="p">${p.item}</div><div class="p" style="color:var(--tx3)">${p.st}</div></span><button class="mini ${p.act === 'Принять взнос' ? 'brass' : 'glass'}">${p.act === 'Принять взнос' ? `Взнос ${rub(p.down)}` : p.act}</button></div>`).join('')}
  </section>

  <div class="sh"><h2>Под риском</h2><span class="meta">${M.risk.length} · осталось <b class="num coral">${rub(M.riskLeft)}</b></span></div>
  <section class="late" aria-label="Под риском">
    ${M.risk.map((c) => `<a class="lr" href="4-contract.html"><span class="l"><div class="n">${c.name}</div><div class="p">осталось ${rub(c.remaining)} · ${c.item}</div></span><span class="r"><div class="a num coral">${rub(c.overdueAmt)}</div><div class="s">${c.overdueDays} дн.</div></span></a>`).join('')}
    <div class="riskline"><span>Просрочено сейчас, всего</span><b class="num">${rub(M.overdue)}</b></div>
  </section>

  <div class="sh"><h2>С опозданием</h2><span class="meta">${M.late.length} · осталось <b class="num">${rub(M.left('late'))}</b></span></div>
  <div class="stack">
    ${M.late.map((c, i, all) => band(c, rub(c.remaining), nextTxt(c), `${c.lateCount === 1 ? `опоздал${sfx(c.name)} 1 раз` : `опаздывал${sfx(c.name)} ${c.lateCount} раза`}, до ${c.maxLate} дн.`, i === all.length - 1)).join('')}
  </div>

  <div class="sh tight"><h2>Вовремя</h2><span class="meta">${M.ok.length} · осталось <b class="num">${rub(M.left('ok'))}</b></span></div>
  <div class="stack">
    ${okShown.map((c, i, all) => band(c, rub(c.remaining), nextTxt(c), '', i === all.length - 1)).join('')}
  </div>
  <a class="more" href="#"><span>Ещё ${okHidden.length} · осталось <b class="num">${rub(sum(okHidden, (c) => c.remaining))}</b></span>${ic('chevR', 16, 1.8)}</a>

  <div class="sh"><h2>Закрыты в ноябре</h2><span class="meta">${M.closed.length}</span></div>
  <section class="list">
    ${M.closed.map((c) => `<div class="lr"><span class="st ok">${ic('check', 15, 2.2)}</span><span class="l"><div class="n">${c.name}</div><div class="p">${c.item}</div><div class="p">закрыт ${dms(c.inst[c.n - 1].paid.d)}, вовремя</div></span><span class="r"><div class="a num">${rub(c.price)}</div></span></div>`).join('')}
  </section>
</main>
${dock('cards')}
`);

// =====================================================================
// 4. CONTRACT CARD (Беслан Цечоев)
// =====================================================================
const contractCSS = `
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px}
.nav .t{font-size:14px;color:var(--tx2);letter-spacing:.04em}
.edges{position:relative;height:22px}
.edges i{position:absolute;left:0;right:0;height:22px;border-radius:14px 14px 0 0}
.edges i:nth-child(1){top:0;margin:0 26px;background:#1e2533;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.edges i:nth-child(2){top:10px;margin:0 13px;background:#262230;box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.pulled{display:flex;flex-direction:column;padding:18px 18px 16px;border-radius:18px;
  box-shadow:0 -8px 20px -8px rgba(0,0,0,.8),0 34px 50px -22px rgba(0,0,0,.95),inset 0 1px 0 rgba(242,145,127,.40)}
.pulled .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.pulled .n{font-size:19px;font-weight:500;letter-spacing:-.015em}
.pulled .p{font-size:13.5px;color:#cfb2ad;margin-top:3px}
.pulled .lbl{font-size:12.5px;margin-top:22px;margin-bottom:6px;color:#cfb2ad}
.pulled .big{font-size:46px;font-weight:250;letter-spacing:-.03em;line-height:1}
.pulled .big .cur{font-size:26px;margin-left:4px;color:#cfb2ad}
.pulled .of{font-size:13px;color:#cfb2ad;margin:7px 0 0}
.pulled .left{display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 12px;padding-top:12px;border-top:1px solid rgba(242,145,127,.14);font-size:13.5px;color:#cfb2ad}
.pulled .left b{font-size:18px;font-weight:500;color:var(--tx)}
.pulled .foot{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:11.5px;letter-spacing:.12em;color:#b8958f}
.cta{margin-top:18px}
.cta .btn{width:100%;height:54px;font-size:16px;border-radius:16px}
.amts{display:flex;gap:8px;margin-top:8px}
.amts span{flex:1;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:500;background:rgba(255,255,255,.06);color:var(--tx2)}
.amts span.on{background:rgba(220,187,130,.14);color:var(--brass);box-shadow:inset 0 0 0 1px rgba(220,187,130,.35)}
.cta .row{display:grid;grid-template-columns:1fr 54px;gap:8px;margin-top:8px}
.cta .row .btn{height:50px;font-size:15px}
.remind{font-size:12.5px;color:var(--tx3);margin:8px 4px 0}
.note{margin-top:16px;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.note .q{font-size:15px;margin-top:10px;line-height:1.45}
.note .by{font-size:13px;color:var(--tx2);margin-top:6px}
.flow{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:4px 0}
.fr{display:grid;grid-template-columns:72px 1fr auto;gap:10px;align-items:baseline;padding:11px 16px}
.fr+.fr{border-top:1px solid var(--line)}
.fr .m{font-size:14px;font-weight:500}
.fr .t{font-size:13px;color:var(--tx2);line-height:1.4}
.fr .a{font-size:15px;font-weight:500;text-align:right}
.sched{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:4px 0}
.srow{display:grid;grid-template-columns:28px 1fr auto;gap:12px;align-items:center;padding:11px 16px}
.srow+.srow{border-top:1px solid var(--line)}
.dot{width:26px;height:26px;border-radius:50%;display:grid;place-items:center}
.dot.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.dot.okl{background:rgba(232,185,100,.14);color:var(--amber)}
.dot.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.dot.next{box-shadow:inset 0 0 0 1.5px var(--brass)}
.dot.wait{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.18)}
.srow .d{font-size:15px;font-weight:500}
.srow .s{font-size:12.5px;color:var(--tx2);margin-top:2px}
.srow .s.cr{color:var(--coral)} .srow .s.am{color:var(--amber)}
.srow .a{font-size:15px;font-weight:500;text-align:right}
.srow.mut .d,.srow.mut .a{color:var(--tx2);font-weight:400}
.stot{display:flex;justify-content:space-between;padding:12px 16px;border-top:1px solid var(--line);font-size:13.5px;color:var(--tx2)}
.stot b{color:var(--tx);font-weight:500}
.who{display:flex;align-items:center;gap:12px;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.who .av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:600;font-size:14px;background:rgba(220,187,130,.13);color:var(--brass)}
.who .l{flex:1}
.who .n{font-size:15px;font-weight:500}
.who .p{font-size:13px;color:var(--tx2);margin-top:2px}
`;

const B = M.cs.find((c) => c.id === 'Т-000017');
const bLate = B.inst.find((x) => !x.paid && x.due < TODAY);
const bDec = B.inst.find((x) => inDec(x.due));
const ticks = (c) => `<div class="ticks">${c.inst.map((x) => `<i class="${x.paid ? 'paid' : x.due < TODAY ? 'late' : ''}"></i>`).join('')}</div>`;
const srow = (x) => {
  if (x.paid) {
    const l = days(x.due, x.paid.d);
    return `<div class="srow"><span class="dot ${l > 0 ? 'okl' : 'ok'}">${ic('check', 14, 2.2)}</span><div><div class="d">${dm(x.due)}</div><div class="s ${l > 0 ? 'am' : ''}">${l > 0 ? `оплачен ${dms(x.paid.d)}, опоздал на ${l} дн.` : 'оплачен в срок'}</div><div class="s">${x.paid.how || ''} · принял ${x.paid.by || ''}</div></div><div class="a num">${rub(x.amt)}</div></div>`;
  }
  if (x.due < TODAY) return `<div class="srow"><span class="dot bad">${ic('alert', 13, 2)}</span><div><div class="d">${dm(x.due)}</div><div class="s cr">не оплачен · ${days(x.due, TODAY)} дн.</div></div><div class="a num coral">${rub(x.amt)}</div></div>`;
  const isNext = x === B.inst.find((y) => !y.paid && y.due >= TODAY);
  return `<div class="srow ${isNext ? '' : 'mut'}"><span class="dot ${isNext ? 'next' : 'wait'}"></span><div><div class="d">${dm(x.due)}</div>${isNext ? '<div class="s">следующий</div>' : ''}</div><div class="a num">${rub(x.amt)}</div></div>`;
};

const contract = page(`Договор ${B.id}`, contractCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-contracts.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="t">${B.id}</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <div class="edges" aria-hidden="true"><i></i><i></i></div>
  <article class="wcard m-late pulled">
    <div class="head"><div><div class="n">${B.name}</div><div class="p">${B.item}</div></div><span class="chip coral">${ic('alert', 13, 2)}${B.overdueDays} дн.</span></div>
    <div class="lbl">Просрочено</div>
    <div class="big num">${num(B.overdueAmt)}<span class="cur">₽</span></div>
    <div class="of">платёж ${dm(bLate.due)} · обещал внести до 20 ноября</div>
    <div class="left"><span>Осталось всего</span><span><b class="num">${rub(B.remaining)}</b> <span class="num">из ${rub(B.price)}</span></span></div>
    ${ticks(B)}
    <div class="foot"><span>ВЗЯЛ ${dm(B.start).toUpperCase()}</span><span>ВНЁС ${num(B.paidTotal)} ₽</span></div>
  </article>

  <div class="cta">
    <button class="btn btn-brass">${ic('ruble', 19, 1.9)}Принять оплату</button>
    <div class="amts"><span class="on num">${rub(B.overdueAmt)} · просрочка</span><span>Другая сумма</span></div>
    <div class="row">
      <button class="btn btn-glass">${ic('chat', 18)}Напомнить в WhatsApp</button>
      <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
    </div>
    <p class="remind">Последнее напоминание — сегодня в 11:20, повторять рано.</p>
  </div>

  <section class="note">
    <span class="chip amber">Платит тяжело</span>
    <p class="q">«Задержали зарплату, обещал до 20-го»</p>
    <p class="by">Ибрагим, продавец · сегодня в 11:20</p>
  </section>

  <div class="sh"><h2>В деньгах месяца</h2></div>
  <section class="flow">
    <div class="fr"><span class="m">Ноябрь</span><span class="t">ждали ${rub(bLate.amt)} — не пришло. Пока есть просрочка, весь остаток ${rub(B.remaining)} в «под риском».</span><span class="a num coral">0 ₽</span></div>
    <div class="fr"><span class="m">Если внесёт</span><span class="t">${rub(B.overdueAmt)} до 20 ноября — ноябрь получит +${rub(B.overdueAmt)}, договор перейдёт в «платят с опозданием».</span><span class="a num sage">+${rub(B.overdueAmt)}</span></div>
    <div class="fr"><span class="m">Декабрь</span><span class="t">по графику ${dm(bDec.due)}; сейчас в прогнозе — «от должников».</span><span class="a num">${rub(bDec.amt)}</span></div>
  </section>

  <div class="sh"><h2>График и оплаты</h2><span class="meta num">взнос + ${B.n} × ${rub(B.amts[0])}</span></div>
  <section class="sched">
    <div class="srow"><span class="dot ok">${ic('check', 14, 2.2)}</span><div><div class="d">${dm(B.start)}</div><div class="s">взнос · наличные · принял Тимур (вы)</div></div><div class="a num">${rub(B.down)}</div></div>
    ${B.inst.map(srow).join('')}
    <div class="stot"><span>Внёс <b class="num">${rub(B.paidTotal)}</b></span><span>осталось <b class="num">${rub(B.remaining)}</b></span></div>
  </section>

  <div class="sh"><h2>Покупатель</h2></div>
  <section class="who">
    <span class="av">${initials(B.name)}</span>
    <div class="l"><div class="n">${B.name}</div><div class="p num">+7 928 731-40-17</div><div class="p">3-й договор · 2 закрыты без опозданий (2024, 2025)</div></div>
    ${ic('chevR', 18, 1.8)}
  </section>
</main>
${dock('cards')}
`);

// =====================================================================
// 5. MORE + month report
// =====================================================================
const moreCSS = `
.member{position:relative;border-radius:18px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;overflow:hidden;color:#20180c;
  background:radial-gradient(120% 90% at 100% 0%,rgba(255,250,235,.55),transparent 50%),linear-gradient(150deg,#ecd3a4 0%,#cfae74 45%,#a98552 100%);
  box-shadow:0 30px 50px -24px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.6)}
.member .shop{font-size:20px;font-weight:500;letter-spacing:-.02em}
.member .role{font-size:13.5px;color:#4a3a20;margin-top:4px}
.member .chipm{width:40px;height:30px;border-radius:7px;background:linear-gradient(135deg,#f3e2bf,#bf9c62);box-shadow:inset 0 0 0 1px rgba(70,50,20,.25)}
.quick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}
.q{display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--r);background:var(--s1);font-size:14px;font-weight:500;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.q .ib{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);flex:none}
.q.main .ib{background:linear-gradient(170deg,#e9cc95,#c39f63);color:#1b140a}
.rep{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:16px}
.rep .h{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.rep .h b{color:var(--tx);font-weight:500}
.chart{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:14px;align-items:end;height:150px;margin-top:22px;padding:0 4px;border-bottom:1px solid rgba(255,255,255,.16)}
.col{position:relative;display:flex;flex-direction:column;justify-content:flex-end;height:100%}
.col i{display:block;width:100%}
.col .p{background:var(--brass);border-radius:0 0 3px 3px}
.col .w{border-radius:4px 4px 0 0;background:rgba(220,187,130,.10);box-shadow:inset 0 0 0 1.5px rgba(220,187,130,.45)}
.col .p:first-child,.col .w+.p{border-radius:4px 4px 0 0}
.col .w+.p{border-radius:0}
.col .lab{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:13px;font-weight:500;color:var(--tx)}
.xl{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding:6px 4px 0;font-size:12px;color:var(--tx2);text-align:center}
.xl .on{color:var(--tx);font-weight:500}
.leg2{display:flex;gap:16px;margin-top:14px;font-size:12.5px;color:var(--tx2)}
.leg2 span{display:flex;align-items:center;gap:6px}
.rows{margin-top:14px;border-top:1px solid var(--line)}
.rows div{display:flex;justify-content:space-between;padding:9px 0;font-size:14px;color:var(--tx2)}
.rows div+div{border-top:1px solid var(--line)}
.rows b{color:var(--tx);font-weight:500}
.rows .tot{color:var(--tx)}
.rows .tot b{font-size:16px}
.sbar{display:flex;height:10px;border-radius:5px;overflow:hidden;gap:2px;margin-top:14px}
.sbar i{display:block;height:100%}
.group{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.grow{display:flex;align-items:center;gap:14px;padding:13px 14px 13px 16px}
.grow+.grow{border-top:1px solid var(--line)}
.grow .gi{color:var(--brass);flex:none;display:grid}
.grow .l{flex:1;min-width:0}
.grow .n{font-size:15px;font-weight:500}
.grow .p{font-size:13px;color:var(--tx2);margin-top:2px}
.grow .ch{color:var(--tx3);display:grid}
.ver{text-align:center;color:var(--tx3);font-size:12.5px;margin-top:22px}
`;

const grow = (icon, n, p) => `<a class="grow" href="#"><span class="gi">${ic(icon, 21)}</span><span class="l"><div class="n">${n}</div>${p ? `<div class="p">${p}</div>` : ''}</span><span class="ch">${ic('chevR', 17, 1.8)}</span></a>`;
const wMax = Math.max(...M.weeks.map((w) => w.paid + w.wait));
const CH = 150 - 24; // px reserved: room for the one label above the tallest column
const cur = M.weeks.findIndex((w) => w.a <= 15 && 15 <= w.b);
const chart = `<div class="chart" role="img" aria-label="Платежи ноября по неделям">${M.weeks.map((w, i) => {
  const hp = (w.paid / wMax) * CH, hw = (w.wait / wMax) * CH;
  return `<div class="col">${i === cur ? `<span class="lab num" style="bottom:${hp + hw + 6}px">${rub(w.paid + w.wait)}</span>` : ''}${w.wait ? `<i class="w" style="height:${hw}px"></i>` : ''}${w.paid ? `<i class="p" style="height:${hp}px"></i>` : ''}</div>`;
}).join('')}</div><div class="xl">${M.weeks.map((w, i) => `<span class="${i === cur ? 'on' : ''}">${w.a}–${w.b}${i === cur ? ', сейчас' : ''}</span>`).join('')}</div>`;
const gOk = M.left('ok'), gLate = M.left('late');

const more = page('Ещё', moreCSS, `
<main class="page">
  <header class="top"><div><h1>Ещё</h1></div></header>
  <section class="member" aria-label="Магазин">
    <div><div class="shop">Электроника Назрань</div><div class="role">Тимур Евлоев · владелец</div></div>
    <span class="chipm" aria-hidden="true"></span>
  </section>
  <nav class="quick">
    <a class="q main" href="#"><span class="ib">${ic('filePlus', 20)}</span>Новая рассрочка</a>
    <a class="q" href="#"><span class="ib">${ic('calc', 20)}</span>Калькулятор</a>
  </nav>

  <div class="sh"><h2>Отчёт за ноябрь</h2><span class="meta">на 15 ноября</span></div>
  <section class="rep">
    <div class="h"><span>Платежи по неделям</span><span>дни месяца</span></div>
    ${chart}
    <div class="leg2"><span><span class="sw" style="background:var(--brass)"></span>пришло</span><span><span class="sw" style="box-shadow:inset 0 0 0 1.5px rgba(220,187,130,.6)"></span>ждём</span></div>
    <div class="rows">
      ${M.weeks.map((w) => `<div><span>${w.a}–${w.b} ноября</span><span class="num">${w.paid ? `пришло <b>${rub(w.paid)}</b>` : ''}${w.paid && w.wait ? ' · ' : ''}${w.wait ? `ждём <b>${rub(w.wait)}</b>` : ''}</span></div>`).join('')}
      <div class="tot"><span>Вернётся в ноябре</span><b class="num">${rub(M.back)}</b></div>
      <div><span>Взносы новых договоров</span><span class="num"><b>${rub(sum(M.novDown, (c) => c.down))}</b> · ${M.novDown.length} договор</span></div>
      <div><span>Отдали товаром в ноябре</span><span class="num"><b>${rub(sum(M.novDown, (c) => c.price - c.down))}</b></span></div>
    </div>
  </section>

  <div class="sh"><h2>Кто как платит</h2><span class="meta">у покупателей <b class="num">${rub(M.U)}</b></span></div>
  <section class="rep">
    <div class="sbar" role="img" aria-label="Остаток по группам"><i style="width:${pct(gOk, M.U)};background:var(--sage)"></i><i style="width:${pct(gLate, M.U)};background:var(--amber)"></i><i style="width:${pct(M.riskLeft, M.U)};background:var(--coral)"></i></div>
    <div class="rows" style="border-top:0;margin-top:8px">
      <div><span><span class="dotm" style="background:var(--sage)"></span>Платят вовремя · ${M.ok.length}</span><b class="num">${rub(gOk)}</b></div>
      <div><span><span class="dotm" style="background:var(--amber)"></span>С опозданием · ${M.late.length}</span><b class="num">${rub(gLate)}</b></div>
      <div><span><span class="dotm" style="background:var(--coral)"></span>Под риском · ${M.risk.length}</span><b class="num coral">${rub(M.riskLeft)}</b></div>
    </div>
  </section>

  <div class="sh"><h2>Магазин</h2></div>
  <section class="group">
    ${grow('box', 'Товары', '148 позиций в витрине')}
    ${grow('clock', 'Варианты рассрочки', '3, 4, 5, 6, 8, 10 и 12 месяцев')}
    ${grow('users', 'Сотрудники', 'Тимур (вы), Ибрагим — продавец')}
    ${grow('chat', 'WhatsApp и витрина', 'заявки приходят сюда')}
  </section>

  <div class="sh"><h2>Настройки</h2></div>
  <section class="group">
    ${grow('sliders', 'Магазин и реквизиты', '')}
    ${grow('shield', 'Вход и безопасность', '')}
  </section>
  <p class="ver">Рассрочка · Назрань</p>
</main>
${dock('grid')}
`);

const files = { '1-month': month, '2-applications': applications, '3-contracts': contracts, '4-contract': contract, '5-more': more, '6-calm': calm };
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);

// =====================================================================
// CHECK.md: reconciliation written from the same model.
// =====================================================================
const L = [];
const ok = (cond, text) => L.push(`- ${cond ? '✔' : '✘ ОШИБКА'} ${text}`);
L.push('# Сверка цифр — вариант Б «Деньги месяца»', '', `Пересчитано скриптом \`mesyac-src/build.mjs\` из одной модели данных, ${new Date().toISOString().slice(0, 10)}. Сегодня ${TODAY} (по брифу — суббота).`, '');
L.push('## Договоры', '', '| № | Покупатель | Цена | Взнос | График | Внёс | Осталось | Просрочено | Группа |', '|---|---|---:|---:|---|---:|---:|---:|---|');
for (const c of M.cs) {
  const g = c.amts.at(-1) === c.amts[0] ? `${c.n} × ${num(c.amts[0])}` : `${c.n - 1} × ${num(c.amts[0])} + ${num(c.amts.at(-1))}`;
  L.push(`| ${c.id} | ${c.name} | ${num(c.price)} | ${num(c.down)} | ${g} | ${num(c.paidTotal)} | ${num(c.remaining)} | ${c.overdueAmt ? `${num(c.overdueAmt)} · ${c.overdueDays} дн.` : '—'} | ${{ risk: 'под риском', late: 'с опозданием', ok: 'вовремя', closed: 'закрыт' }[c.group]} |`);
}
L.push('', '## Проверки', '');
for (const c of M.cs) ok(c.paidTotal + c.remaining === c.price && sum(c.amts) === c.price - c.down, `${c.name}: взнос + график = цена ${num(c.price)}; внёс ${num(c.paidTotal)} + осталось ${num(c.remaining)} = цена`);
ok(M.U === M.left('ok') + M.left('late') + M.riskLeft, `У покупателей ${num(M.U)} = вовремя ${num(M.left('ok'))} + с опозданием ${num(M.left('late'))} + под риском ${num(M.riskLeft)} (${M.active.length} ${plural(M.active.length, 'договор', 'договора', 'договоров')})`);
ok(M.riskLeft === sum(M.risk, (c) => c.remaining), `Под риском ${num(M.riskLeft)} = ${M.risk.map((c) => num(c.remaining)).join(' + ')}`);
ok(M.overdue === sum(M.risk, (c) => c.overdueAmt), `Просрочено сейчас ${num(M.overdue)} = ${M.risk.map((c) => num(c.overdueAmt)).join(' + ')}`);
ok(M.paid === sum(M.weeks, (w) => w.paid), `Пришло в ноябре ${num(M.paid)} (${pays(M.novPaid.length)}) = ${M.novPaid.map((p) => `${short(p.c.name)} ${num(p.x.amt)}`).join(' + ')}`);
ok(M.wait === sum(M.weeks, (w) => w.wait), `Ещё ждём ${num(M.wait)} (${pays(M.novWait.length)}) = ${M.novWait.map((p) => `${short(p.c.name)} ${num(p.x.amt)} (${dms(p.x.due)})`).join(' + ')}`);
ok(M.back === M.paid + M.wait && M.back >= 150000 && M.back <= 250000, `Вернётся в ноябре ${num(M.back)} = пришло + ждём; месячный сбор в разумных 150–250 тыс.`);
ok(M.back + sum(M.risk.flatMap((c) => c.inst.filter((x) => !x.paid && inNov(x.due))), (x) => x.amt) === sum(M.cs.flatMap((c) => c.inst.filter((x) => inNov(x.due))), (x) => x.amt) + sum(M.novPaid.filter((p) => !inNov(p.x.due)), (p) => p.x.amt), 'Ноябрь по графикам = вернётся + неоплаченные ноябрьские платежи должников');
ok(M.todayPlan === M.todayPaid + sum(M.today.filter((t) => !t.x.paid), (t) => t.x.amt), `Сегодня: план ${num(M.todayPlan)} = пришло ${num(M.todayPaid)} + ждём ${num(M.todayPlan - M.todayPaid)}; ${M.today.map((t) => `${short(t.c.name)} ${t.x.k}-й из ${t.c.n}, осталось ${num(t.c.remaining)}`).join('; ')}`);
ok(M.calSum === sum(M.cal, (d) => sum(d.items, (i) => i.x.amt)), `7 дней (16–22 нояб.) ${num(M.calSum)}: ${M.cal.map((d) => `${wd(d.d)} ${D(d.d).getUTCDate()} ${d.items.length ? num(sum(d.items, (i) => i.x.amt)) : '—'}`).join(', ')}`);
ok(M.wait === (M.todayPlan - M.todayPaid) + M.calSum + sum(M.novWait.filter((p) => p.x.due > '2026-11-22'), (p) => p.x.amt), 'Ещё ждём = сегодня + 7 дней + 23–30 ноября');
ok(M.decWait === M.decOk + M.decLate, `Декабрь: ждём ${num(M.decWait)} = вовремя ${num(M.decOk)} + с опозданием ${num(M.decLate)}; от должников отдельно ${num(M.decRisk)}`);
ok(MC.back === M.back && MC.paid === M.paid + (M.todayPlan - M.todayPaid), `Вечер (6-й экран): пришло ${num(MC.paid)}, ждём ${num(MC.wait)}, вернётся ${num(MC.back)} — то же, что днём`);
for (const a of APPS) {
  const g = a.price - a.down, { m, last } = split(g, a.n);
  ok(m * (a.n - 1) + last === g && last <= m, `Заявка ${a.who}: отдаём ${num(g)} = ${a.n - 1} × ${num(m)} + ${num(last)}`);
}
for (const p of PENDING) { const g = p.price - p.down, { m, last } = split(g, p.n); ok(m * (p.n - 1) + last === g, `Ждёт подписи ${p.name}: ${num(p.price)} − ${num(p.down)} = ${p.n - 1} × ${num(m)} + ${num(last)}; в «у покупателей» не входит, товар в магазине`); }
ok(B.inst.find((x) => x.paid).paid.d === '2026-10-09' && B.overdueDays === 10, `Беслан: 5 окт. оплачен 9 окт. (опоздал на 4 дн.), 5 нояб. не оплачен — 10 дн., просрочено ${num(B.overdueAmt)}, осталось ${num(B.remaining)} из ${num(B.price)}`);
const bad = L.filter((l) => l.includes('✘')).length;
L.push('', bad ? `**Несостыковок: ${bad}.**` : '**Все проверки сходятся.**', '');
writeFileSync(`${OUT}/CHECK.md`, L.join('\n'));
console.log('check errors', bad);
