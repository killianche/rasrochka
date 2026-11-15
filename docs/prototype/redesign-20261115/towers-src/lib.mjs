// Shared geometry, icons and page shell for the «Кладка» (Masonry) redesign.
// Everything is plain SVG / HTML strings; build.mjs assembles the five screens.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rub = (n) =>
  new Intl.NumberFormat('ru-RU').format(n).replace(/ | /g, ' ');
// thin space between thousand groups keeps sums on one line and tabular
export const money = (n, cls = '') =>
  `<span class="m ${cls}">${rub(n)}<span class="r"> ₽</span></span>`;

const PALETTE = {
  paid: ['#D9C8A8', '#CFBB96', '#C6AF88', '#DDD0B5', '#C9B48F'],
  late: ['#D9C8A8', '#CFBB96', '#C6AF88', '#DDD0B5', '#C9B48F'],
  lit: ['#E3A24A', '#D38B2C', '#DB9840', '#C98328', '#E7AE5C'],
  over: ['#B04A37', '#A3392A', '#BC5B45', '#9A3526', '#B65340'],
};

/**
 * A tapering Ingush tower built from courses of stone.
 * segs (bottom → top): { rows, state: 'paid'|'late'|'lit'|'over'|'plan' }
 * roof: 'done' (stepped pyramid with finial) | 'ghost' (dashed) | 'none'
 * Returns { svg, centers[] (y-centre of each segment, svg coords), height }.
 */
export function tower({ w = 120, segs, roof = 'ghost', rowH = 10, seed = 7, taper = 0.18,
  windows = false, gap = 1.2, pad = 2, stroke = '#2A241F', roofScale = 0.62, ghostColor = '#8C7F71' }) {
  const r = rng(seed);
  const rows = segs.reduce((s, x) => s + x.rows, 0);
  const bodyH = rows * rowH;
  const topW = w * (1 - taper);
  const roofH = roof === 'none' ? 0 : topW * roofScale + (roof === 'done' ? rowH * 0.9 : 0);
  const H = Math.ceil(bodyH + roofH + pad * 2);
  const W = Math.ceil(w + pad * 2);
  const baseY = H - pad;
  const cx = W / 2;
  const half = (y) => (w - (w - topW) * ((baseY - y) / bodyH)) / 2; // half width at y
  let out = '';
  let row = 0;
  const centers = [];
  segs.forEach((seg) => {
    const y0 = baseY - row * rowH;
    const y1 = baseY - (row + seg.rows) * rowH;
    centers.push((y0 + y1) / 2);
    if (seg.state === 'plan') {
      const h0 = half(y0), h1 = half(y1);
      out += `<path d="M${cx - h0} ${y0 - gap / 2}L${cx - h1} ${y1 + gap / 2}H${cx + h1}L${cx + h0} ${y0 - gap / 2}Z" fill="none" stroke="${ghostColor}" stroke-width="1.2" stroke-dasharray="3 3"/>`;
      for (let k = 1; k < seg.rows; k++) {
        const yy = y0 - k * rowH; const hh = half(yy);
        out += `<path d="M${cx - hh + 3} ${yy}H${cx + hh - 3}" stroke="${ghostColor}" stroke-width=".8" opacity=".35"/>`;
      }
    } else {
      const pal = PALETTE[seg.state];
      for (let k = 0; k < seg.rows; k++) {
        const yb = y0 - k * rowH; const yt = yb - rowH;
        const hb = half(yb), ht = half(yt);
        // stones across the course, staggered
        let x = -1 + (k % 2 ? 0.12 : 0.0);
        const cuts = [];
        x = (k + row) % 2 ? 0.17 + r() * 0.12 : 0.28 + r() * 0.12;
        while (x < 0.86) { cuts.push(x); x += 0.2 + r() * 0.22; }
        const edges = [0, ...cuts, 1];
        for (let s = 0; s < edges.length - 1; s++) {
          const a = edges[s], b = edges[s + 1];
          const xb0 = cx - hb + a * 2 * hb + gap / 2, xb1 = cx - hb + b * 2 * hb - gap / 2;
          const xt0 = cx - ht + a * 2 * ht + gap / 2, xt1 = cx - ht + b * 2 * ht - gap / 2;
          const fill = pal[Math.floor(r() * pal.length)];
          const missing = seg.state === 'over' && seg.crack && k === Math.floor(seg.rows / 2) && s === 1;
          if (missing) {
            out += `<path d="M${xb0} ${yb - gap / 2}L${xt0} ${yt + gap / 2}H${xt1}L${xb1} ${yb - gap / 2}Z" fill="none" stroke="#A3392A" stroke-width="1" stroke-dasharray="2 2"/>`;
            continue;
          }
          out += `<path d="M${xb0.toFixed(2)} ${(yb - gap / 2).toFixed(2)}L${xt0.toFixed(2)} ${(yt + gap / 2).toFixed(2)}H${xt1.toFixed(2)}L${xb1.toFixed(2)} ${(yb - gap / 2).toFixed(2)}Z" fill="${fill}"/>`;
        }
      }
      if (windows && (seg.state === 'paid' || seg.state === 'late' || seg.state === 'lit') && seg.rows >= 4) {
        const wy = y0 - seg.rows * rowH * 0.62;
        out += `<rect x="${cx - 2.2}" y="${wy}" width="4.4" height="${rowH * 1.3}" rx="1" fill="#3A322B"/>`;
      }
    }
    row += seg.rows;
  });
  const topY = baseY - bodyH;
  const ht = topW / 2;
  if (roof === 'done') {
    // corbelled cornice + stepped pyramidal roof + finial stone
    const corn = rowH * 0.9;
    out += `<path d="M${cx - ht - 2} ${topY}H${cx + ht + 2}L${cx + ht + 3} ${topY - corn}H${cx - ht - 3}Z" fill="#7C6A55"/>`;
    const apex = topY - corn - topW * roofScale;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const yA = topY - corn - (topY - corn - apex) * t0;
      const yB = topY - corn - (topY - corn - apex) * t1;
      const wA = (ht + 3) * (1 - t0), wB = (ht + 3) * (1 - t1);
      out += `<path d="M${cx - wA} ${yA}L${cx - wB} ${yB + 0.6}H${cx + wB}L${cx + wA} ${yA}Z" fill="${i % 2 ? '#6B5A47' : '#5E4E3D'}"/>`;
    }
    out += `<path d="M${cx - 2.6} ${apex + 3}L${cx} ${apex - 4}L${cx + 2.6} ${apex + 3}Z" fill="#3A322B"/>`;
  } else if (roof === 'ghost') {
    const apex = topY - topW * roofScale;
    out += `<path d="M${cx - ht} ${topY - 1}L${cx} ${apex}L${cx + ht} ${topY - 1}" fill="none" stroke="${ghostColor}" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  }
  return { svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${out}</svg>`, centers, height: H, width: W };
}

/** Background ridge — Джейрах silhouette, purely atmospheric. */
export function farRidge(w, h, seed, color, opacity = 1) {
  const r = rng(seed);
  let d = `M0 ${h}`;
  let x = 0;
  while (x < w) {
    const peak = h * (0.15 + r() * 0.55);
    const step = 18 + r() * 34;
    d += ` L${(x + step * 0.55).toFixed(1)} ${peak.toFixed(1)} L${(x + step).toFixed(1)} ${(h * (0.45 + r() * 0.3)).toFixed(1)}`;
    x += step;
  }
  d += ` L${w} ${h}Z`;
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
}

/** Ram's-horn scroll — the felt-carpet border motif, as a repeatable unit. */
export const hornSymbol = `<symbol id="horn" viewBox="0 0 32 14"><path d="M16 13V9.5C16 5 12 2.2 8.2 2.6 4.8 3 3 5.6 3.6 8.2c.5 2 2.4 3 4.2 2.5 1.5-.4 2.2-1.9 1.6-3.1-.4-.9-1.5-1.2-2.2-.7M16 9.5C16 5 20 2.2 23.8 2.6 27.2 3 29 5.6 28.4 8.2c-.5 2-2.4 3-4.2 2.5-1.5-.4-2.2-1.9-1.6-3.1.4-.9 1.5-1.2 2.2-.7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></symbol>`;
export const hornRow = (n, cls = 'horns') =>
  `<div class="${cls}" aria-hidden="true">${Array.from({ length: n }, () => '<svg width="32" height="14"><use href="#horn"/></svg>').join('')}</div>`;

/** A thin course of stones used as a structural divider. */
export function course(w, h, seed, colors = ['#D9CCB4', '#CFC0A4', '#D4C6AC', '#C8B898']) {
  const r = rng(seed);
  let x = 0, out = '';
  while (x < w) {
    const sw = 22 + r() * 40;
    out += `<rect x="${x.toFixed(1)}" y="0" width="${Math.max(0, Math.min(sw, w - x) - 2).toFixed(1)}" height="${h}" rx="1.2" fill="${colors[Math.floor(r() * colors.length)]}"/>`;
    x += sw;
  }
  return `<svg class="course" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
}

const I = (p, extra = '') => `<svg class="i" viewBox="0 0 24 24" ${extra} aria-hidden="true">${p}</svg>`;
export const icon = {
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  phone: I('<path d="M6.2 3.8h2.6l1.6 4.3-2 1.3a10.5 10.5 0 0 0 6.2 6.2l1.3-2 4.3 1.6v2.6a1.8 1.8 0 0 1-1.9 1.8A15.7 15.7 0 0 1 4.4 5.7a1.8 1.8 0 0 1 1.8-1.9z"/>'),
  chat: I('<path d="M4.5 19.5l1.2-3.6a7.8 7.8 0 1 1 3 2.6z"/><path d="M9.2 9.3c.3 2.4 2.1 4.3 4.6 4.8"/>'),
  wallet: I('<path d="M17 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9.5a1.5 1.5 0 0 0-1.5-1.5H4.5"/><circle cx="16.3" cy="13.5" r="1.1" fill="currentColor" stroke="none"/>'),
  chevron: I('<path d="M9.5 6l6 6-6 6"/>'),
  back: I('<path d="M14.5 6l-6 6 6 6"/>'),
  dots: I('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  x: I('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  bell: I('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
  ruble: I('<path d="M9 20V4.5h5a3.75 3.75 0 0 1 0 7.5H6.5M6.5 16H14"/>'),
  calc: I('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" stroke-width="2.2"/>'),
  cash: I('<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6.5 9.5v5M17.5 9.5v5"/>'),
  chart: I('<path d="M4 20h16M7 16.5v-4M12 16.5V6.5M17 16.5v-7"/>'),
  box: I('<path d="M3.5 7.6L12 3.5l8.5 4.1v8.8L12 20.5l-8.5-4.1z"/><path d="M3.5 7.6L12 11.7l8.5-4.1M12 11.7v8.8"/>'),
  users: I('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M16 5.3a3.2 3.2 0 0 1 0 6.3M20.5 19.5a5.4 5.4 0 0 0-3.4-5"/>'),
  tag: I('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.2 7.2a1 1 0 0 1-1.4 0z"/><circle cx="8" cy="8" r="1.4"/>'),
  sliders: I('<path d="M4 7h9M18 7h2M4 17h3M12 17h8"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>'),
  pin: I('<path d="M12 21s-6.5-5.6-6.5-10.8a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.3"/>'),
  userPlus: I('<circle cx="10" cy="8.5" r="3.4"/><path d="M4 19.5a6 6 0 0 1 12 0M19 8v6M16 11h6"/>'),
  filePlus: I('<path d="M14 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8z"/><path d="M14 3.5V8h4.5M12 11v6M9 14h6"/>'),
  door: I('<path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h9"/>'),
  calendar: I('<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  clock: I('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
  // tab icons — each carries the metaphor
  tToday: I('<path d="M2.5 19.5h19M3.5 19.5l5.5-8 3.5 4.5 3-3.5 5 7"/><circle cx="17" cy="6.5" r="2.2"/>'),
  tApps: I('<rect x="3.5" y="15.5" width="17" height="4.5" rx="1"/><path d="M12 15.5V20"/><rect x="6.5" y="9" width="11" height="4.5" rx="1" stroke-dasharray="2.2 2"/><path d="M12 3.5v3M10.5 5h3" />'),
  tClients: I('<path d="M2.5 20.5h19M4.5 20.5V10l3-3 3 3v10.5M13.5 20.5V7l3.5-3.5L20.5 7v13.5"/><path d="M7.5 13v2M17 10.5v2"/>'),
  tMore: I('<path d="M7 20.5V8.5l5-5 5 5v12z"/><path d="M7 12.5h10M7 16.5h10"/>'),
};

export const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Geologica:wght@400;500;600;700&family=Sofia+Sans+Extra+Condensed:wght@600;700;800&display=swap" rel="stylesheet">`;

export function tabbar(active, badge = 3) {
  const t = (key, ic, label, extra = '') =>
    `<a class="tab${active === key ? ' on' : ''}" href="#" ${active === key ? 'aria-current="page"' : ''}>${ic}${extra}<span>${label}</span></a>`;
  return `<nav class="tabbar" aria-label="Разделы">
    ${course(390, 5, 91)}
    <div class="tabs">
      ${t('today', icon.tToday, 'Сегодня')}
      ${t('apps', icon.tApps, 'Заявки', `<b class="badge">${badge}</b>`)}
      <a class="keystone" href="#" aria-label="Принять платёж">${icon.ruble}<span>Принять</span></a>
      ${t('clients', icon.tClients, 'Клиенты')}
      ${t('more', icon.tMore, 'Ещё')}
    </div>
  </nav>`;
}

export function page(title, body, css) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title>${FONTS}<style>${css}</style></head><body><svg width="0" height="0" style="position:absolute">${hornSymbol}</svg>${body}</body></html>`;
}
