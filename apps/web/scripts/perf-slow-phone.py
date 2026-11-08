# «Слабый телефон» (цикл 10): Chromium с замедлением процессора в 4 раза
# (CDP Emulation.setCPUThrottlingRate), 390 px, сеть как есть. Меряем время от
# перехода до картинок на договоре (полоса и лента) и на «Сегодня» (кольцо и
# мини-график) — и сравниваем с заголовком страницы (картинка не должна ждать
# дольше текста); самую длинную задачу главного потока (Long Tasks API).
# Цикл 11: «Сегодня» «Большого магазина» (столбики, полоса долга) и обзор админки
# (плитки с мини-графиком).
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/perf-slow-phone.py [кабинет]
import json
import subprocess
import sys

from playwright.sync_api import sync_playwright

K = sys.argv[1] if len(sys.argv) > 1 else "https://rasrochka-kabinet.217-177-75-68.sslip.io"


def sql(q):
    return subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True,
    ).stdout.strip()


T17 = sql("select id from contracts where number = 'Т-000017' and org_id = (select id from orgs where name = 'Электроника Назрань')")
LONG = """() => { window.__long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries())
  window.__long = Math.max(window.__long, e.duration); }).observe({ type: 'longtask', buffered: true }); }"""
out = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(**p.devices["iPhone 13"], locale="ru-RU")
    PAGES = [
        ("owner-electronics", "contract", f"/contracts/{T17}", "[role=progressbar]"),
        ("owner-electronics", "today", "/today", "svg.size-ring, [aria-label*='Пришло за']"),
        ("owner-big", "today-big", "/today", "[role=img][aria-label*='Придёт'], [role=img][aria-label*='недел']"),
        ("admin", "admin-overview", "/admin", "section[aria-label] svg, section[aria-label] [aria-label]"),
    ]
    who_now = None
    page = None
    for who, name, path, sel in PAGES:
        if who != who_now:
            if page is not None:
                page.close()
            page = ctx.new_page()
            page.goto(f"{K}/demo/{who}", wait_until="networkidle")
            cdp = ctx.new_cdp_session(page)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
            who_now = who
        for run in range(3):
            page.add_init_script(LONG)
            page.goto(K + path)
            page.wait_for_selector("main h1", timeout=30_000)
            h1 = page.evaluate("() => performance.now()")
            page.wait_for_selector(sel, timeout=30_000)
            ms = page.evaluate("() => performance.now()")
            nav = page.evaluate("() => performance.getEntriesByType('navigation')[0]?.startTime ?? 0")
            page.wait_for_timeout(600)
            longest = page.evaluate("() => window.__long ?? 0")
            out.setdefault(name, []).append({
                "toHeadingMs": round(h1 - nav),
                "toVisualMs": round(ms - nav),
                "longestTaskMs": round(longest),
            })
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=2))
