# Генератор прототипа «Бизнес-счёт»: 5 самодостаточных HTML-экранов 390 px.
import base64, pathlib

OUT = pathlib.Path('/tmp/redesign-out5/bizbank')
OUT.mkdir(parents=True, exist_ok=True)
FONT = base64.b64encode(pathlib.Path('/root/.fonts/Onest-VF.ttf').read_bytes()).decode()

NB = ' '

def m(v, cur=True):
    s = f'{v:,}'.replace(',', NB)
    return s + (NB + '₽' if cur else '')

# ---------- иконки (lucide, stroke) ----------
I = {
 'receive': "<path d='M17 7 7 17'/><path d='M17 17H7V7'/>",
 'doc': "<path d='M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'/><path d='M14 2v4a2 2 0 0 0 2 2h4'/><path d='M9 15h6'/><path d='M12 18v-6'/>",
 'userplus': "<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M19 8v6M22 11h-6'/>",
 'bell': "<path d='M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'/><path d='M10.3 21a1.94 1.94 0 0 0 3.4 0'/>",
 'phone': "<path d='M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'/>",
 'chat': "<path d='M7.9 20A9 9 0 1 0 4 16.1L2 22Z'/>",
 'search': "<circle cx='11' cy='11' r='7.5'/><path d='m20.5 20.5-4.2-4.2'/>",
 'filter': "<path d='M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4'/>",
 'chev': "<path d='m9 18 6-6-6-6'/>",
 'chevdown': "<path d='m6 9 6 6 6-6'/>",
 'back': "<path d='m12 19-7-7 7-7'/><path d='M19 12H5'/>",
 'more': "<circle cx='5' cy='12' r='1.2' fill='currentColor'/><circle cx='12' cy='12' r='1.2' fill='currentColor'/><circle cx='19' cy='12' r='1.2' fill='currentColor'/>",
 'cal': "<rect x='3' y='4' width='18' height='18' rx='3'/><path d='M16 2v4M8 2v4M3 10h18'/>",
 'inbox': "<path d='M22 12h-6l-2 3h-4l-2-3H2'/><path d='M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'/>",
 'users': "<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/>",
 'grid': "<rect x='3' y='3' width='7' height='7' rx='2'/><rect x='14' y='3' width='7' height='7' rx='2'/><rect x='3' y='14' width='7' height='7' rx='2'/><rect x='14' y='14' width='7' height='7' rx='2'/>",
 'box': "<path d='M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z'/><path d='M3.3 7 12 12l8.7-5M12 22V12'/>",
 'wallet': "<path d='M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1'/><path d='M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'/>",
 'calc': "<rect width='16' height='20' x='4' y='2' rx='2'/><path d='M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01'/>",
 'chart': "<path d='M3 3v18h18'/><path d='M18 17V9M13 17V5M8 17v-3'/>",
 'tag': "<path d='M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z'/><circle cx='7.5' cy='7.5' r='.6' fill='currentColor'/>",
 'badge': "<rect width='18' height='18' x='3' y='3' rx='3'/><circle cx='12' cy='10' r='3'/><path d='M7 21v-1a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v1'/>",
 'pin': "<path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/>",
 'logout': "<path d='M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'/><path d='m16 17 5-5-5-5M21 12H9'/>",
 'check': "<path d='M20 6 9 17l-5-5'/>",
 'alert': "<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/><path d='M12 9v4M12 17h.01'/>",
 'clock': "<circle cx='12' cy='12' r='9.5'/><path d='M12 7v5l3.5 2'/>",
 'undo': "<path d='M9 14 4 9l5-5'/><path d='M4 9h10.5a5.5 5.5 0 0 1 0 11H11'/>",
 'x': "<path d='M18 6 6 18M6 6l12 12'/>",
 'plus': "<path d='M5 12h14M12 5v14'/>",
 'cash': "<rect width='20' height='12' x='2' y='6' rx='2'/><circle cx='12' cy='12' r='2'/><path d='M6 12h.01M18 12h.01'/>",
 'mobile': "<rect width='14' height='20' x='5' y='2' rx='2.5'/><path d='M12 18h.01'/>",
 'book': "<path d='M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z'/><path d='M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'/>",
 'info': "<circle cx='12' cy='12' r='9.5'/><path d='M12 16v-4M12 8h.01'/>",
 'flag': "<path d='M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z'/><path d='M4 22v-7'/>",
 'draft': "<path d='M12 20h9'/><path d='M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'/>",
 'ban': "<circle cx='12' cy='12' r='9.5'/><path d='m5.3 5.3 13.4 13.4'/>",
}

def ic(name, size=20, sw=1.9, cls=''):
    return (f"<svg class='ic {cls}' width='{size}' height='{size}' viewBox='0 0 24 24' fill='none' "
            f"stroke='currentColor' stroke-width='{sw}' stroke-linecap='round' stroke-linejoin='round'>{I[name]}</svg>")

CSS = """
@font-face{font-family:'Onest';src:url(data:font/ttf;base64,__FONT__) format('truetype');font-weight:100 900;font-display:block}
:root{
 --bg:#F2F4F7;--card:#fff;--ink:#0E1A2B;--ink2:#465466;--ink3:#667283;--line:#E8ECF1;--line2:#F0F3F6;
 --b50:#EBF4FB;--b100:#D8E9F5;--b200:#B8D6EC;--b300:#8DBDE0;--b500:#1570A8;--b600:#115F90;--b700:#0D4C75;
 --red:#C8343A;--red2:#962127;--red50:#FCEDED;--red100:#F7D7D8;
 --amb:#8C5A00;--amb50:#FFF3DD;
 --grn:#16785A;--grn50:#E4F4EC;
 --sl50:#EEF1F5;--sl:#56657A;
 --sh:0 1px 2px rgba(15,35,60,.04),0 6px 20px rgba(15,35,60,.06);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg)}
body{width:390px;font-family:'Onest',system-ui,sans-serif;color:var(--ink);font-size:15px;line-height:1.35;
 -webkit-font-smoothing:antialiased;font-feature-settings:'tnum' 1,'lnum' 1;font-variant-numeric:tabular-nums lining-nums}
.ic{flex:none;display:block}
.num{white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.rub{font-size:.62em;font-weight:600;opacity:.85}

/* статус-бар */
.sb{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 26px 0 30px;font-weight:600;font-size:15px}
.sb .r{display:flex;gap:6px;align-items:center}

/* шапка-баланс */
.hero{position:relative;color:#fff;padding-bottom:22px;border-radius:0 0 28px 28px;overflow:hidden;
 background:radial-gradient(120% 80% at 100% 0%,rgba(110,200,240,.45) 0%,rgba(110,200,240,0) 55%),
 linear-gradient(160deg,#0A4A78 0%,#1570A8 50%,#2593CB 100%)}
.top{display:flex;align-items:center;justify-content:space-between;padding:6px 16px 0}
.org{display:flex;align-items:center;gap:10px}
.av{flex:none;display:grid;place-items:center;border-radius:50%;font-weight:600;letter-spacing:-.01em}
.org .av{width:36px;height:36px;background:rgba(255,255,255,.2);font-size:13px;color:#fff}
.org b{font-size:15px;font-weight:600}
.org .chev{opacity:.8}
.tbtn{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.16);display:grid;place-items:center;color:#fff}
.tbtns{display:flex;gap:8px}
.bal{padding:22px 20px 0}
.lbl{font-size:14px;color:rgba(255,255,255,.82);display:flex;align-items:center;gap:8px}
.pill{font-size:12px;font-weight:600;padding:3px 9px;border-radius:99px;background:rgba(255,255,255,.18);color:#fff}
.big{font-size:46px;font-weight:700;letter-spacing:-.035em;line-height:1.05;margin-top:6px}
.big .rub{font-size:28px;opacity:.8}
.subrow{display:flex;justify-content:space-between;align-items:baseline;margin-top:14px;font-size:14px;color:rgba(255,255,255,.85)}
.subrow b{color:#fff;font-weight:600}
.hbar{height:6px;border-radius:6px;background:rgba(255,255,255,.22);margin-top:8px;overflow:hidden}
.hbar i{display:block;height:100%;border-radius:6px;background:#fff}
.acts{display:flex;justify-content:space-between;padding:22px 22px 0}
.act{display:flex;flex-direction:column;align-items:center;gap:8px;width:72px;font-size:13px;font-weight:500;text-align:center}
.act .c{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.18);color:#fff;
 box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.act.pri .c{background:#fff;color:var(--b600);box-shadow:0 6px 16px rgba(5,40,70,.25)}
.acts.light .act{color:var(--ink)}
.acts.light .act .c{background:var(--b50);color:var(--b500);box-shadow:none}
.acts.light .act.pri .c{background:var(--b500);color:#fff;box-shadow:0 6px 14px rgba(21,112,168,.28)}

/* обычная шапка */
.head{padding:4px 20px 0;display:flex;align-items:center;justify-content:space-between}
.h1{font-size:30px;font-weight:700;letter-spacing:-.03em}
.ibtn{width:40px;height:40px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:var(--sh);color:var(--ink)}
.ibtn.pri{background:var(--b500);color:#fff;box-shadow:0 6px 14px rgba(21,112,168,.28)}

.wrap{padding:16px 16px 8px;display:flex;flex-direction:column;gap:12px}
.card{background:var(--card);border-radius:22px;box-shadow:var(--sh);padding:18px;position:relative}
.card.flush{padding:6px 0}
.ch{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ct{font-size:15px;font-weight:600;color:var(--ink);display:flex;align-items:center;gap:8px}
.cm{font-size:13px;color:var(--ink3)}
.link{display:flex;align-items:center;gap:2px;color:var(--b500);font-size:14px;font-weight:600}
.v1{font-size:30px;font-weight:700;letter-spacing:-.03em;line-height:1.1;margin-top:6px}
.v1 .rub{font-size:19px}
.v2{font-size:22px;font-weight:700;letter-spacing:-.025em}
.v2 .rub{font-size:15px}
.red{color:var(--red)}
.sec{font-size:13px;font-weight:600;color:var(--ink3);padding:10px 4px 0;display:flex;justify-content:space-between}

/* строки списков */
.row{display:flex;align-items:center;gap:12px;padding:11px 18px;position:relative}
.row + .row::before{content:'';position:absolute;left:70px;right:18px;top:0;height:1px;background:var(--line2)}
.row .av{width:40px;height:40px;font-size:14px}
.row .mid{flex:1;min-width:0}
.row .t{font-size:15px;font-weight:600;line-height:1.25}
.row .s{font-size:13px;color:var(--ink3);margin-top:2px;line-height:1.3}
.row .end{text-align:right;flex:none}
.row .amt{font-size:15px;font-weight:600}
.row .es{font-size:12px;color:var(--ink3);margin-top:3px;white-space:nowrap}
.cbtn{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--b50);color:var(--b500);flex:none}
.avb{background:var(--b50);color:var(--b600)}
.avr{background:var(--red50);color:var(--red)}
.ava{background:var(--amb50);color:var(--amb)}
.avs{background:var(--sl50);color:var(--sl)}
.avg{background:var(--grn50);color:var(--grn)}
.chip{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;padding:3px 8px;border-radius:99px;white-space:nowrap;line-height:1.25}
.chip.r{background:var(--red50);color:var(--red)}
.chip.rr{background:var(--red100);color:var(--red2)}
.chip.b{background:var(--b50);color:var(--b600)}
.chip.a{background:var(--amb50);color:var(--amb)}
.chip.s{background:var(--sl50);color:var(--sl)}
.chip.g{background:var(--grn50);color:var(--grn)}

/* кнопки */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 18px;border-radius:99px;font:600 15px 'Onest';white-space:nowrap}
.btn.pri{background:var(--b500);color:#fff;box-shadow:0 6px 14px rgba(21,112,168,.25)}
.btn.sec2{background:var(--b50);color:var(--b600)}
.btn.ghost{background:var(--sl50);color:var(--ink)}
.btn.sm{height:36px;padding:0 14px;font-size:14px}
.btn.full{width:100%}

/* сегменты */
.seg{display:flex;background:#E6EAF0;border-radius:14px;padding:3px;gap:2px}
.seg span{flex:1;text-align:center;font-size:14px;font-weight:600;color:var(--ink2);padding:8px 6px;border-radius:11px;white-space:nowrap}
.seg span.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(15,35,60,.12)}
.seg em{font-style:normal;font-weight:600;color:var(--ink3);margin-left:4px}
.seg .on em{color:var(--b500)}
.seg em.rd{color:var(--red)}

/* столбчатые графики */
.cols{display:flex;align-items:flex-end;gap:10px;height:132px;margin-top:16px;padding-bottom:0}
.col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:6px}
.col .bv{font-size:12px;font-weight:600;color:var(--ink2);white-space:nowrap}
.col .bar{width:100%;border-radius:8px 8px 3px 3px}
.axis{display:flex;gap:10px;border-top:1px solid var(--line);margin-top:0;padding-top:7px}
.axis span{flex:1;text-align:center;font-size:12px;color:var(--ink3);white-space:nowrap}
.stk{display:flex;height:10px;border-radius:6px;overflow:hidden;gap:2px;margin-top:14px}
.stk i{display:block;height:100%}
.leg{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.leg div{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink2)}
.leg .dot{width:8px;height:8px;border-radius:3px;flex:none}
.leg b{margin-left:auto;color:var(--ink);font-weight:600}

/* таб-бар */
.tabs{margin-top:16px;background:rgba(255,255,255,.96);border-top:1px solid var(--line);display:flex;padding:8px 8px 28px}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;font-weight:500;color:var(--ink3);position:relative}
.tab .ti{width:56px;height:32px;border-radius:99px;display:grid;place-items:center}
.tab.on{color:var(--b600);font-weight:600}
.tab.on .ti{background:var(--b50)}
.badge{position:absolute;top:-2px;left:calc(50% + 6px);min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:var(--b500);color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;line-height:1;box-shadow:0 0 0 2px #fff}
"""

def statusbar(dark=False):
    col = '#fff' if not dark else 'var(--ink)'
    return (f"<div class='sb' style='color:{col}'><span>9:41</span><span class='r'>"
            "<svg width='18' height='12' viewBox='0 0 18 12'><rect x='0' y='8' width='3' height='4' rx='1' fill='currentColor'/><rect x='5' y='5.5' width='3' height='6.5' rx='1' fill='currentColor'/><rect x='10' y='3' width='3' height='9' rx='1' fill='currentColor'/><rect x='15' y='0' width='3' height='12' rx='1' fill='currentColor'/></svg>"
            "<svg width='25' height='12' viewBox='0 0 25 12'><rect x='.5' y='.5' width='21' height='11' rx='3.5' fill='none' stroke='currentColor' opacity='.45'/><rect x='2' y='2' width='16' height='8' rx='2' fill='currentColor'/><rect x='23' y='4' width='1.6' height='4' rx='.8' fill='currentColor' opacity='.5'/></svg>"
            "</span></div>")

def tabs(active, badge=2):
    items = [('today', 'cal', 'Сегодня'), ('apps', 'inbox', 'Заявки'), ('clients', 'users', 'Клиенты'), ('more', 'grid', 'Ещё')]
    out = []
    for key, icn, lab in items:
        b = f"<span class='badge'>{badge}</span>" if key == 'apps' and badge else ''
        out.append(f"<div class='tab{' on' if key == active else ''}'><span class='ti'>{ic(icn, 22)}</span>{b}{lab}</div>")
    return "<nav class='tabs'>" + ''.join(out) + "</nav>"

def page(title, body):
    css = CSS.replace('__FONT__', FONT)
    return (f"<!doctype html><html lang='ru'><head><meta charset='utf-8'>"
            f"<meta name='viewport' content='width=390, initial-scale=1'><title>{title}</title>"
            f"<style>{css}</style></head><body>{body}</body></html>")

def big(v):
    s = f'{v:,}'.replace(',', NB)
    return f"<span class='num'>{s}<span class='rub'>{NB}₽</span></span>"

def cols(data, max_v, height=96):
    bars, axis = [], []
    for lab, val, color, vlabel in data:
        h = max(3, round(height * val / max_v)) if val else 3
        colr = color if val else 'var(--line)'
        bars.append(f"<div class='col'><span class='bv'>{vlabel}</span><span class='bar' style='height:{h}px;background:{colr}'></span></div>")
        axis.append(f"<span>{lab}</span>")
    return f"<div class='cols'>{''.join(bars)}</div><div class='axis'>{''.join(axis)}</div>"

# =====================================================================
# 1. Сегодня
# =====================================================================
def screen_today():
    overdue = [
        ('ЕЗ', 'Евлоева З.', 'iPhone 15', 40, 15000),
        ('БМ', 'Белхароев М.', 'Холодильник', 20, 20200),
        ('МХ', 'Мутальева Х.', 'AirPods Pro', 15, 3900),
        ('ЦБ', 'Цечоев Б.', 'Из тетради', 10, 6000),
        ('ПФ', 'Плиева Ф.', 'Пылесос Samsung', 10, 2200),
    ]
    rows = ''.join(
        f"<div class='row'><span class='av avr'>{a}</span><div class='mid'><div class='t'>{n}</div>"
        f"<div class='s'>{p}</div></div><div class='end'><div class='amt num'>{m(v)}</div>"
        f"<div class='es'><span class='chip {'rr' if d > 30 else 'r'}'>{d} дн.</span></div></div>"
        f"<span class='cbtn'>{ic('phone', 18)}</span></div>" for a, n, p, d, v in overdue)

    aging = cols([
        ('1–7 дн.', 0, '', '0'),
        ('8–30 дн.', 32300, 'var(--red)', m(32300)),
        ('31–90 дн.', 15000, 'var(--red2)', m(15000)),
        ('90+ дн.', 0, '', '0'),
    ], 32300)

    forecast = cols([
        ('15 нояб.', 61500, 'var(--b500)', m(61500)),
        ('22 нояб.', 58200, 'var(--b200)', m(58200)),
        ('29 нояб.', 31400, 'var(--b200)', m(31400)),
        ('6 дек.', 36900, 'var(--b200)', m(36900)),
    ], 61500)

    body = f"""
<header class='hero'>
 {statusbar()}
 <div class='top'>
  <div class='org'><span class='av'>ЭН</span><b>Электроника Назрань</b>{ic('chevdown', 18, cls='chev')}</div>
  <div class='tbtns'><span class='tbtn'>{ic('search', 19)}</span><span class='tbtn'>{ic('chart', 19)}</span></div>
 </div>
 <div class='bal'>
  <div class='lbl'>Пришло сегодня <span class='pill'>15 ноября</span></div>
  <div class='big'>{big(114303)}</div>
  <div class='subrow'><span>из <b class='num'>{m(134503)}</b></span><span>ждём <b class='num'>{m(20200)}</b></span></div>
  <div class='hbar'><i style='width:85%'></i></div>
 </div>
 <div class='acts'>
  <div class='act pri'><span class='c'>{ic('receive', 22, 2.2)}</span>Принять</div>
  <div class='act'><span class='c'>{ic('doc', 22)}</span>Рассрочка</div>
  <div class='act'><span class='c'>{ic('userplus', 22)}</span>Клиент</div>
  <div class='act'><span class='c'>{ic('bell', 22)}</span>Напомнить</div>
 </div>
</header>
<main class='wrap'>
 <section class='card flush'>
  <div class='ch' style='padding:12px 18px 2px'><span class='ct'>Ждём сегодня</span><span class='cm'>1 платёж</span></div>
  <div class='row'><span class='av avb'>КИ</span><div class='mid'><div class='t'>Котиев Ислам</div><div class='s'>Холодильник Side-by-Side</div></div>
   <div class='end'><div class='amt num'>{m(20200)}</div></div></div>
  <div style='padding:4px 18px 14px;display:flex;gap:8px'>
   <span class='btn pri sm' style='flex:1'>{ic('receive', 18, 2.2)}Принять</span>
   <span class='btn sec2 sm' style='flex:1'>{ic('bell', 18)}Напомнить</span>
  </div>
 </section>

 <section class='card'>
  <div class='ch'><span class='ct'>Просрочка</span><span class='link'>5 клиентов{ic('chev', 18)}</span></div>
  <div class='v1 red'>{big(47300)}</div>
  {aging}
 </section>

 <section class='card flush'>
  <div class='ch' style='padding:12px 18px 4px'><span class='ct'>С кого начинать</span><span class='cm'>по дням просрочки</span></div>
  {rows}
 </section>

 <section class='card flush'>
  <div class='row'><span class='av avb'>{ic('inbox', 20)}</span><div class='mid'><div class='t'>Новые заявки</div>
   <div class='s'>Телевизор LG · кондиционер</div></div>
   <span class='chip b' style='font-size:14px;padding:4px 11px'>2</span>{ic('chev', 18, cls='')}</div>
 </section>

 <section class='card'>
  <div class='ch'><span class='ct'>Придёт за неделю</span><span class='cm'>4 недели</span></div>
  <div class='v1'>{big(61500)}</div>
  {forecast}
 </section>

 <section class='card'>
  <div class='ch'><span class='ct'>Остаток по рассрочкам</span><span class='cm'>22 рассрочки</span></div>
  <div class='v1'>{big(1284600)}</div>
  <div class='stk'><i style='flex:1237300;background:var(--b500)'></i><i style='flex:47300;background:var(--red);min-width:6px'></i></div>
  <div class='leg'>
   <div><span class='dot' style='background:var(--b500)'></span>Платят по графику<b class='num'>{m(1237300)}</b></div>
   <div><span class='dot' style='background:var(--red)'></span>В просрочке<b class='num'>{m(47300)}</b></div>
  </div>
 </section>

 <section class='card flush'>
  <div class='ch' style='padding:12px 18px 2px'><span class='ct'>Касса</span><span class='link'>16 платежей{ic('chev', 18)}</span></div>
  <div class='row'><span class='av avb'>И</span><div class='mid'><div class='t'>Ибрагим</div>
   <div class='stk' style='height:6px;margin-top:7px'><i style='width:100%;background:var(--b500)'></i></div></div>
   <div class='end'><div class='amt num'>{m(130000)}</div></div></div>
  <div class='row'><span class='av avb'>Х</span><div class='mid'><div class='t'>Хадижат</div>
   <div class='stk' style='height:6px;margin-top:7px;background:var(--line2)'><i style='width:3%;background:var(--b500)'></i></div></div>
   <div class='end'><div class='amt num'>{m(3000)}</div></div></div>
  <div class='row'><span class='av avs'>{ic('undo', 18)}</span><div class='mid'><div class='t'>Сторно</div><div class='s'>с причиной, видно в истории</div></div>
   <div class='end'><div class='amt num'>1</div></div></div>
 </section>
</main>
{tabs('today')}
"""
    return page('Сегодня — Бизнес-счёт', body)

# =====================================================================
# 2. Заявки
# =====================================================================
def screen_apps():
    def actions(primary_label, primary_icon):
        return f"""
  <div style='display:flex;gap:8px;margin-top:16px'>
   <span class='btn pri' style='flex:1'>{ic(primary_icon, 18, 2.2)}{primary_label}</span>
   <span class='btn ghost' style='padding:0 16px'>Отказать</span>
  </div>
  <div class='acts light' style='padding:16px 4px 0'>
   <div class='act'><span class='c'>{ic('phone', 20)}</span>Позвонить</div>
   <div class='act'><span class='c'>{ic('chat', 20)}</span>WhatsApp</div>
   <div class='act'><span class='c'>{ic('check', 20, 2.2)}</span>Связались</div>
   <div class='act'><span class='c'>{ic('more', 20)}</span>Ещё</div>
  </div>"""

    body = f"""
{statusbar(dark=True)}
<div class='head'><span class='h1'>Заявки</span><span class='ibtn'>{ic('search', 20)}</span></div>
<main class='wrap'>
 <div class='seg'><span class='on'>Новые<em>2</em></span><span>Все</span></div>

 <section class='card' style='padding:16px 18px'>
  <div style='display:flex;justify-content:space-between;align-items:center;gap:12px'>
   <div><div class='cm'>Сумма новых заявок</div><div class='v2' style='margin-top:2px'>{big(54990)}</div></div>
   <div style='text-align:right'><div class='cm'>без товара</div><div class='v2' style='margin-top:2px'>1</div></div>
  </div>
 </section>

 <section class='card'>
  <div style='display:flex;gap:12px;align-items:flex-start'>
   <span class='av avb' style='width:44px;height:44px'>{ic('mobile', 20)}</span>
   <div style='flex:1;min-width:0'>
    <div style='font-size:16px;font-weight:600;line-height:1.25'>Телевизор LG 55″ 4K Smart TV</div>
    <div class='cm' style='margin-top:3px'>Покупатель с витрины</div>
    <div class='cm num'>+7 (938) 000-01-02</div>
   </div>
  </div>
  <div style='display:flex;gap:6px;margin-top:12px;flex-wrap:wrap'>
   <span class='chip b'>{ic('clock', 13, 2.2)}Новая</span><span class='chip s'>13 ноября, 09:33</span>
  </div>
  <div style='margin-top:16px;background:var(--bg);border-radius:16px;padding:14px 16px;display:grid;grid-template-columns:1fr 1fr;gap:14px 12px'>
   <div><div class='cm'>Цена</div><div style='font-size:17px;font-weight:700;margin-top:2px' class='num'>{m(54990)}</div></div>
   <div><div class='cm'>Платёж в месяц</div><div style='font-size:17px;font-weight:700;margin-top:2px;color:var(--b600)' class='num'>{m(4583)}</div></div>
   <div><div class='cm'>Срок</div><div style='font-size:17px;font-weight:700;margin-top:2px' class='num'>12 мес.</div></div>
   <div><div class='cm'>Первый взнос</div><div style='font-size:17px;font-weight:700;margin-top:2px' class='num'>без взноса</div></div>
  </div>
  {actions('Одобрить', 'check')}
 </section>

 <section class='card'>
  <div style='display:flex;gap:12px;align-items:flex-start'>
   <span class='av avs' style='width:44px;height:44px'>{ic('search', 20)}</span>
   <div style='flex:1;min-width:0'>
    <div style='font-size:16px;font-weight:600;line-height:1.25'>Заявка без товара</div>
    <div class='cm' style='margin-top:3px'>Покупатель с витрины</div>
    <div class='cm num'>+7 (938) 000-01-04</div>
   </div>
  </div>
  <div style='display:flex;gap:6px;margin-top:12px;flex-wrap:wrap'>
   <span class='chip b'>{ic('clock', 13, 2.2)}Новая</span><span class='chip s'>12 ноября, 09:33</span>
  </div>
  <div style='margin-top:16px;background:var(--bg);border-radius:16px;padding:14px 16px'>
   <div style='font-size:16px;font-weight:500;line-height:1.35'>«Ищу кондиционер до <span class='num'>{m(40000)}</span>»</div>
   <div style='display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px'>
    <div><div class='cm'>Срок</div><div style='font-size:15px;font-weight:600;margin-top:2px'>обсудим</div></div>
    <div><div class='cm'>Первый взнос</div><div style='font-size:15px;font-weight:600;margin-top:2px'>без взноса</div></div>
   </div>
  </div>
  {actions('Подобрать товар', 'box')}
 </section>
</main>
{tabs('apps')}
"""
    return page('Заявки — Бизнес-счёт', body)

# =====================================================================
# 3. Клиенты
# =====================================================================
def screen_clients():
    groups = [
        ('Просрочка', 5, 'red', [
            ('ЕЗ', 'Евлоева Зарема', 'Apple iPhone 15', 45000, ('r', 'просрочка 15 000 ₽ · 40 дн.'), 'avr'),
            ('БМ', 'Белхароев Магомед', 'Холодильник Side-by-Side', 120950, ('r', 'просрочка 20 200 ₽ · 20 дн.'), 'avr'),
            ('МХ', 'Мутальева Хадижат', 'AirPods Pro', 23174, ('r', 'просрочка 3 900 ₽ · 15 дн.'), 'avr'),
            ('ЦБ', 'Цечоев Беслан', 'Из тетради', 12000, ('r', 'просрочка 6 000 ₽ · 10 дн.'), 'avr'),
            ('ПФ', 'Плиева Фатима', 'Пылесос Samsung', 13094, ('r', 'просрочка 2 200 ₽ · 10 дн.'), 'avr'),
        ]),
        ('По графику', 10, 'b', [
            ('КИ', 'Котиев Ислам', 'Холодильник Side-by-Side', 120950, ('b', 'платёж сегодня'), 'avb'),
            ('ЯХ', 'Яндиев Хасан', 'Samsung Galaxy S24', 75590, ('', 'след. 15 дек.'), 'avb'),
            ('ЯХ', 'Яндиев Хасан', 'Стиральная машина Indesit', 22190, ('', 'след. 15 дек.'), 'avb'),
            ('ГР', 'Галаев Руслан', 'Микроволновая печь', 10070, ('', 'след. 15 дек.'), 'avb'),
            ('МЛ', 'Мальсагова Лейла', 'Пылесос Dyson V12', 55430, ('', 'след. 15 дек.'), 'avb'),
            ('ГР', 'Галаев Руслан', 'Стиральная машина LG', 22054, ('', 'след. 15 февр.'), 'avb'),
            ('ДА', 'Дзейтов Ахмед', 'Xiaomi Redmi Note 13', 22166, ('', 'след. 15 дек.'), 'avb'),
            ('ГА', 'Газиков Адам', 'Samsung Galaxy S24', 75590, ('', 'след. 15 дек.'), 'avb'),
            ('ХЗ', 'Хамхоева Залина', 'AirPods Pro', 19274, ('', 'след. 16 дек.'), 'avb'),
            ('КИ', 'Котиев Ислам', 'Пылесос Dyson V12', 44130, ('', 'след. 15 дек.'), 'avb'),
        ]),
        ('Ждут подтверждения', 3, 'a', [
            ('АХ', 'Аушева Хава', 'Холодильник Side-by-Side', 132949, ('a', 'ждёт подтверждения'), 'ava'),
            ('АМ', 'Ахильгова Мадина', 'Samsung Galaxy S24', 83089, ('a', 'ждёт подтверждения'), 'ava'),
            ('ЕЗ', 'Евлоева Зарема', 'Xiaomi Redmi Note 13', 23177, ('a', 'ждёт подтверждения'), 'ava'),
        ]),
        ('Черновики и закрытые', 4, 's', [
            ('КИ', 'Котиев Ислам', 'Apple iPhone 13 128 ГБ', 63959, ('s', 'черновик'), 'avs'),
            ('ЕЗ', 'Евлоева Зарема', 'Холодильник Side-by-Side', 132949, ('s', 'отменена'), 'avs'),
            ('ОМ', 'Оздоева Марьям', 'Samsung Galaxy S24', 83089, ('s', 'товар возвращён'), 'avs'),
            ('АТ', 'Арсамаков Тимур', 'Ноутбук Lenovo IdeaPad 3', 0, ('g', 'закрыта'), 'avs'),
        ]),
    ]
    html_groups = []
    for title, cnt, tone, items in groups:
        rows = []
        for a, n, p, rest, (stc, st), avc in items:
            chip = f"<div style='margin-top:5px'><span class='chip {stc}'>{st}</span></div>" if stc else ''
            sub = '' if stc else f"<div class='es'>{st}</div>"
            amt_style = " style='color:var(--ink3)'" if tone == 's' else ''
            rows.append(f"<div class='row'><span class='av {avc}'>{a}</span><div class='mid'><div class='t'>{n}</div>"
                        f"<div class='s'>{p}</div>{chip}</div><div class='end'><div class='amt num'{amt_style}>{m(rest)}</div>{sub}</div></div>")
        dotc = {'red': 'var(--red)', 'b': 'var(--b500)', 'a': '#D99A26', 's': '#A3AEBB'}[tone]
        html_groups.append(
            f"<div class='sec'><span style='display:flex;align-items:center;gap:7px'><i style='width:8px;height:8px;border-radius:3px;background:{dotc};display:block'></i>{title}</span><span>{cnt}</span></div>"
            f"<section class='card flush'>{''.join(rows)}</section>")

    body = f"""
{statusbar(dark=True)}
<div class='head'><span class='h1'>Клиенты</span><span class='btn pri sm' style='height:40px'>{ic('plus', 18, 2.4)}Новая</span></div>
<main class='wrap'>
 <div class='seg'><span class='on'>Рассрочки<em>22</em></span><span>Все клиенты</span></div>
 <div style='display:flex;gap:8px'>
  <div style='flex:1;height:46px;border-radius:14px;background:#fff;box-shadow:var(--sh);display:flex;align-items:center;gap:10px;padding:0 14px;color:var(--ink3);font-size:15px'>{ic('search', 19)}№, ФИО, телефон, паспорт</div>
  <span class='ibtn' style='width:46px;height:46px;border-radius:14px'>{ic('filter', 20)}</span>
 </div>

 <section class='card'>
  <div class='ch'><span class='ct'>Остаток по 22 рассрочкам</span></div>
  <div class='v1' style='font-size:26px'>{big(1284600)}</div>
  <div class='stk' style='height:12px'>
   <i style='flex:5;background:var(--red)'></i><i style='flex:10;background:var(--b500)'></i><i style='flex:3;background:#D99A26'></i><i style='flex:4;background:#C3CBD5'></i>
  </div>
  <div style='display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:6px;margin-top:12px'>
   <div><div class='v2 red' style='font-size:20px'>5</div><div class='cm'>просрочка</div></div>
   <div><div class='v2' style='font-size:20px;color:var(--b600)'>10</div><div class='cm'>по графику</div></div>
   <div><div class='v2' style='font-size:20px;color:var(--amb)'>3</div><div class='cm'>ждут</div></div>
   <div><div class='v2' style='font-size:20px;color:var(--sl)'>4</div><div class='cm'>прочие</div></div>
  </div>
 </section>

 <div style='display:flex;gap:8px;overflow:hidden'>
  <span class='chip' style='background:var(--ink);color:#fff;font-size:14px;padding:8px 14px'>Все 22</span>
  <span class='chip r' style='font-size:14px;padding:8px 14px'>Просрочка 5</span>
  <span class='chip s' style='font-size:14px;padding:8px 14px;background:#fff;box-shadow:var(--sh)'>По графику</span>
 </div>

 {''.join(html_groups)}
</main>
{tabs('clients')}
"""
    return page('Клиенты — Бизнес-счёт', body)

# =====================================================================
# 4. Договор
# =====================================================================
def screen_contract():
    steps = [('взнос', 'ok'), ('окт.', 'ok'), ('нояб.', 'late'), ('дек.', 'next')]
    seg_html = ''
    for lab, st in steps:
        if st == 'ok':
            box = f"<span style='height:30px;border-radius:9px;background:rgba(255,255,255,.92);color:var(--b600);display:grid;place-items:center'>{ic('check', 16, 2.6)}</span>"
        elif st == 'late':
            box = f"<span style='height:30px;border-radius:9px;background:#E6575C;color:#fff;display:grid;place-items:center'>{ic('alert', 16, 2.3)}</span>"
        else:
            box = "<span style='height:30px;border-radius:9px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)'></span>"
        seg_html += f"<div style='flex:1;display:flex;flex-direction:column;gap:6px;text-align:center;font-size:12px;color:rgba(255,255,255,.85)'>{box}{lab}</div>"

    sched = [
        ('avs', ic('wallet', 18), 'Первый взнос', '6 сентября', 4000, ("g", 'оплачен')),
        ('avg', ic('check', 18, 2.4), '6 октября', 'оплачен 15 нояб.', 6000, ('a', 'на 40 дн. позже')),
        ('avr', ic('alert', 18), '5 ноября', 'не оплачен', 6000, ('r', 'просрочка 10 дн.')),
        ('avb', '3', '5 декабря', '3-й из 3', 6000, ('b', 'ждём')),
    ]
    srows = ''.join(
        f"<div class='row'><span class='av {c}'>{i}</span><div class='mid'><div class='t'>{t}</div><div class='s'>{s}</div></div>"
        f"<div class='end'><div class='amt num'>{m(v)}</div><div style='margin-top:4px'><span class='chip {cc}'>{ct}</span></div></div></div>"
        for c, i, t, s, v, (cc, ct) in sched)

    body = f"""
<header class='hero' style='padding-bottom:20px'>
 {statusbar()}
 <div class='top'>
  <span class='tbtn'>{ic('back', 20)}</span>
  <b style='font-size:16px;font-weight:600' class='num'>Т-000017</b>
  <span class='tbtn'>{ic('more', 20)}</span>
 </div>
 <div class='bal' style='padding-top:18px'>
  <div class='lbl'>Осталось заплатить</div>
  <div class='big'>{big(12000)}</div>
  <div class='subrow' style='margin-top:6px'><span>из <b class='num'>{m(22000)}</b> · оплачено <b class='num'>{m(10000)}</b></span></div>
  <div style='display:flex;gap:8px;margin-top:16px'>{seg_html}</div>
 </div>
 <div class='acts'>
  <div class='act pri'><span class='c'>{ic('receive', 22, 2.2)}</span>Принять</div>
  <div class='act'><span class='c'>{ic('chat', 22)}</span>Напомнить</div>
  <div class='act'><span class='c'>{ic('phone', 22)}</span>Позвонить</div>
  <div class='act'><span class='c'>{ic('more', 22)}</span>Ещё</div>
 </div>
</header>
<main class='wrap'>
 <section class='card flush'>
  <div class='row' style='padding-top:12px;padding-bottom:12px'><span class='av avr' style='width:48px;height:48px;font-size:16px'>ЦБ</span>
   <div class='mid'><div class='t' style='font-size:17px'>Цечоев Беслан</div>
    <div style='display:flex;gap:6px;margin-top:6px;flex-wrap:wrap'><span class='chip a'>{ic('flag', 12, 2.2)}платит тяжело</span><span class='chip s'>{ic('book', 12, 2.2)}из тетради</span></div></div>
   {ic('chev', 20)}</div>
  <div style='margin:0 18px 14px;padding:10px 12px;border-radius:12px;background:var(--bg);display:flex;gap:8px;font-size:13px;color:var(--ink2);line-height:1.35'>{ic('info', 16)}<span>Перенесена из тетради — в историю и рейтинг не идёт</span></div>
 </section>

 <section class='card' style='background:var(--red50);box-shadow:none'>
  <div style='display:flex;justify-content:space-between;align-items:flex-start;gap:12px'>
   <div><div class='ct' style='color:var(--red2)'>{ic('alert', 18, 2.1)}Ноябрь не оплачен</div><div class='cm' style='color:var(--red2);opacity:.85;margin-top:3px'>с 5 ноября · 10 дней</div></div>
   <div class='v2 red'>{big(6000)}</div>
  </div>
  <div style='display:flex;gap:8px;margin-top:14px'>
   <span class='btn' style='flex:1;background:var(--red);color:#fff'>{ic('receive', 18, 2.2)}Принять 6&nbsp;000&nbsp;₽</span>
   <span class='btn' style='background:#fff;color:var(--red2);padding:0 16px'>{ic('chat', 18)}WhatsApp</span>
  </div>
 </section>

 <div class='seg'><span class='on'>Платежи<em class='rd'>1</em></span><span>Товар и условия</span><span>Клиент</span></div>

 <section class='card'>
  <div class='ch'><span class='ct'>Отметка просрочки</span><span class='chip a'>Трудности</span></div>
  <div style='font-size:15px;margin-top:10px;line-height:1.4'>«Задержали зарплату, обещал до 20-го»</div>
  <div class='cm' style='margin-top:4px'>Ибрагим Мальсагов · 15 ноября 2026</div>
  <div style='display:flex;gap:8px;margin-top:14px'><span class='btn sec2 sm' style='flex:1'>Изменить отметку</span><span class='btn ghost sm' style='flex:1'>Снять отметку</span></div>
 </section>

 <div class='sec'><span>График платежей</span><span class='num'>взнос 4 000 ₽ + 3 × 6 000 ₽</span></div>
 <section class='card flush'>{srows}</section>

 <div class='sec'><span>Принятые деньги</span><span class='num'>{m(10000)}</span></div>
 <section class='card flush'>
  <div class='row'><span class='av avb'>{ic('mobile', 18)}</span><div class='mid'><div class='t'>Перевод на карту</div><div class='s'>15 ноября · Ибрагим М.</div></div>
   <div class='end'><div class='amt num'>+{m(6000)}</div><div class='link' style='justify-content:flex-end;font-size:13px;margin-top:3px'>{ic('undo', 14, 2.2)}Сторно</div></div></div>
  <div class='row'><span class='av avb'>{ic('cash', 18)}</span><div class='mid'><div class='t'>Взнос наличными</div><div class='s'>6 сентября · Ибрагим М.</div></div>
   <div class='end'><div class='amt num'>+{m(4000)}</div><div class='link' style='justify-content:flex-end;font-size:13px;margin-top:3px'>{ic('undo', 14, 2.2)}Сторно</div></div></div>
  <div style='height:6px'></div>
 </section>

 <section class='card flush'>
  <div class='row'><span class='av avs'>{ic('box', 18)}</span><div class='mid'><div class='t'>Товар</div><div class='s'>взят 6 сентября</div></div>
   <span class='chip g'>{ic('check', 12, 2.6)}Действует</span></div>
 </section>
</main>
{tabs('clients')}
"""
    return page('Договор Т-000017 — Бизнес-счёт', body)

# =====================================================================
# 5. Ещё
# =====================================================================
def screen_more():
    def group(title, items):
        def val(v):
            return f"<span class='cm' style='white-space:nowrap'>{v}</span>" if v else ''
        rows = ''.join(
            f"<div class='row'><span class='av avb' style='width:38px;height:38px'>{ic(i, 19)}</span><div class='mid'><div class='t' style='font-weight:500'>{t}</div></div>"
            f"{val(v)}{ic('chev', 18)}</div>"
            for i, t, v in items)
        return f"<div class='sec'><span>{title}</span></div><section class='card flush'>{rows}</section>"

    body = f"""
{statusbar(dark=True)}
<div class='head'><span class='h1'>Ещё</span><span class='ibtn'>{ic('bell', 20)}</span></div>
<main class='wrap'>
 <section class='card' style='padding:16px 18px'>
  <div style='display:flex;align-items:center;gap:14px'>
   <span class='av' style='width:56px;height:56px;font-size:19px;color:#fff;background:linear-gradient(150deg,#0A4A78,#2593CB)'>ЭН</span>
   <div style='flex:1;min-width:0'><div style='font-size:18px;font-weight:700;letter-spacing:-.015em'>Электроника Назрань</div>
    <div style='display:flex;gap:6px;margin-top:5px'><span class='chip b'>Владелец</span></div></div>
   {ic('chev', 20)}
  </div>
  <div class='acts light' style='padding:20px 6px 2px;justify-content:space-around'>
   <div class='act pri' style='width:92px'><span class='c'>{ic('receive', 22, 2.2)}</span>Принять<br>платёж</div>
   <div class='act' style='width:92px'><span class='c'>{ic('doc', 22)}</span>Новая<br>рассрочка</div>
   <div class='act' style='width:92px'><span class='c'>{ic('userplus', 22)}</span>Новый<br>клиент</div>
  </div>
 </section>

 {group('Главное', [('cal', 'Сегодня', ''), ('inbox', 'Заявки', '2 новые'), ('users', 'Клиенты', '22 рассрочки'), ('box', 'Товары', '')])}
 {group('Деньги', [('wallet', 'Касса', '16 платежей'), ('calc', 'Калькулятор', ''), ('chart', 'Отчёты', '')])}
 {group('Настройки', [('tag', 'Варианты рассрочки', ''), ('badge', 'Сотрудники', '2')])}
 {group('Магазин', [('pin', 'WhatsApp и город', '')])}

 <section class='card flush' style='margin-top:8px'>
  <div class='row'><span class='av avs' style='width:38px;height:38px'>{ic('logout', 19)}</span><div class='mid'><div class='t' style='font-weight:500'>Выйти</div></div></div>
 </section>
</main>
{tabs('more')}
"""
    return page('Ещё — Бизнес-счёт', body)

for name, fn in [('1-today', screen_today), ('2-applications', screen_apps), ('3-clients', screen_clients),
                 ('4-contract', screen_contract), ('5-more', screen_more)]:
    (OUT / f'{name}.html').write_text(fn(), encoding='utf-8')
print('ok')
