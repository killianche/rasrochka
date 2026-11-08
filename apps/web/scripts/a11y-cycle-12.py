# «Видно ли всем» (цикл 12, угол Б): на пяти главных экранах — axe-core (WCAG 2.1
# AA), текст 200 % на 390 px (корневой размер шрифта ×2 в кабинете, крупный шрифт
# кита в приложении покупателя), браузерный зум 200 % (окно 195 px при масштабе
# 6), порядок фокуса с клавиатуры на ПК и меню «⋯» строки с клавиатуры. Пишет
# a11y.json и снимки в папку. Данные не меняет.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/a11y-cycle-12.py <папка> [--only=ключ]
import glob
import json
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
OUT = os.path.abspath(args[0] if args else "docs/shots/2026-11-07-before/a11y")
K = "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = "https://rasrochka-klient.217-177-75-68.sslip.io"
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
AXE = open(sorted(glob.glob(f"{ROOT}/node_modules/.pnpm/axe-core@*/node_modules/axe-core/axe.min.js"))[-1]).read()


def sql(q):
    return subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True).stdout.strip().splitlines()[0]


def contract(store, number):
    return sql(f"select c.id from contracts c join orgs o on o.id = c.org_id where c.number = '{number}' and o.name = '{store}'")


EL = "Электроника Назрань"
SCREENS = [
    ("buyer-home", "buyer-overdue", C, lambda: "/"),
    ("buyer-contract", "buyer-overdue", C, lambda: f"/contract/{contract(EL, 'А-000008')}"),
    ("contract", "owner-electronics", K, lambda: f"/contracts/{contract(EL, 'А-000008')}"),
    ("today", "owner-big", K, lambda: "/today"),
    ("contract-new", "owner-electronics", K, lambda: "/contracts/new"),
    ("cash", "owner-big", K, lambda: "/cash"),
]

# Что обрезано или налезает: элемент с текстом шире своего блока при скрытом
# переполнении, или правый край за окном.
CLIPPED = """() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const hidden = /hidden|clip/.test(s.overflowX + s.overflow) || s.textOverflow === 'ellipsis';
    if ((hidden && el.scrollWidth > el.clientWidth + 1) || r.right > innerWidth + 1)
      out.push((el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50));
  }
  return { clipped: [...new Set(out)].slice(0, 20),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
}"""

FOCUS_NAME = """() => { const el = document.activeElement; if (!el || el === document.body) return null;
  return (el.tagName.toLowerCase() + ': ' + (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 40)); }"""

report = {}


def axe(page):
    page.add_script_tag(content=AXE)
    res = page.evaluate("""async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length,
        targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')) })); }""")
    return res


def login(page, who, base):
    page.goto(f"{base}/demo/{who}", wait_until="networkidle", timeout=45_000)
    page.wait_for_timeout(1000)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    iphone = {**p.devices["iPhone 13"], "viewport": {"width": 390, "height": 844}, "device_scale_factor": 3,
              "locale": "ru-RU", "reduced_motion": "reduce", "bypass_csp": True}
    for key, who, base, path in SCREENS:
        if ONLY and ONLY not in key:
            continue
        rec = report.setdefault(key, {})
        for scheme in ("light", "dark"):
            ctx = browser.new_context(**iphone, color_scheme=scheme)
            page = ctx.new_page()
            login(page, who, base)
            page.goto(base + path(), wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(1200)
            rec[f"axe-{scheme}"] = axe(page)
            if scheme == "light":
                # Текст 200 %: кабинет — корневой размер (всё в rem), приложение — крупный шрифт кита.
                if base == K:
                    # До загрузки: иначе мобильный Chrome на мгновение перестройки
                    # уменьшает масштаб и так и остаётся (ложная «прокрутка вбок»).
                    page.add_init_script(
                        "document.addEventListener('DOMContentLoaded', () => "
                        "{ document.documentElement.style.fontSize = '200%'; })")
                    page.reload(wait_until="networkidle")
                else:
                    page.evaluate("localStorage.setItem('rasrochka.client.largeText', '1')")
                    page.reload(wait_until="networkidle")
                page.wait_for_timeout(1000)
                rec["text200"] = page.evaluate(CLIPPED)
                page.screenshot(path=f"{OUT}/{key}-text200.png", full_page=True)
                if base == C:
                    page.evaluate("localStorage.removeItem('rasrochka.client.largeText')")
            ctx.close()
        # Браузерный зум 200 % на 390: окно 195 CSS px, масштаб 6.
        ctx = browser.new_context(**{**iphone, "viewport": {"width": 195, "height": 422}, "device_scale_factor": 6})
        page = ctx.new_page()
        login(page, who, base)
        page.goto(base + path(), wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1200)
        rec["zoom200"] = page.evaluate(CLIPPED)
        page.screenshot(path=f"{OUT}/{key}-zoom200.png", full_page=True)
        ctx.close()
        print("•", key, "axe", [(v["id"], v["impact"], v["n"]) for v in rec["axe-light"]],
              "текст200", rec["text200"], "зум200", rec["zoom200"], flush=True)

    # Порядок фокуса на ПК: оформление договора и касса.
    desktop = {"viewport": {"width": 1440, "height": 900}, "locale": "ru-RU", "reduced_motion": "reduce", "bypass_csp": True}
    for key, who, path in (("contract-new", "owner-electronics", "/contracts/new"), ("cash", "owner-big", "/cash")):
        if ONLY and ONLY not in key:
            continue
        ctx = browser.new_context(**desktop)
        page = ctx.new_page()
        login(page, who, K)
        page.goto(K + path, wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1200)
        order = []
        for _ in range(30):
            page.keyboard.press("Tab")
            order.append(page.evaluate(FOCUS_NAME))
        # Видна ли рамка фокуса у последнего элемента.
        ring = page.evaluate("""() => { const s = getComputedStyle(document.activeElement);
          return s.outlineStyle !== 'none' && s.outlineWidth !== '0px' || s.boxShadow !== 'none'; }""")
        report.setdefault(key, {})["focus"] = {"order": order, "ringVisible": ring}
        print("• фокус", key, order, "рамка", ring, flush=True)
        ctx.close()

    # Меню «⋯» строки «Сегодня» с клавиатуры: открыть Enter, закрыть Escape, фокус вернулся.
    if not ONLY or "menu" in ONLY:
        ctx = browser.new_context(**desktop)
        page = ctx.new_page()
        login(page, "owner-big", K)
        page.goto(K + "/today", wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1200)
        trigger = page.get_by_role("button", name="Ещё").first
        res = {"found": trigger.count() > 0}
        if res["found"]:
            trigger.focus()
            page.keyboard.press("Enter")
            page.wait_for_timeout(400)
            res["openedMenu"] = page.get_by_role("menu").count() > 0
            res["focusInMenu"] = page.evaluate("() => !!document.activeElement.closest('[role=menu]')")
            page.keyboard.press("Escape")
            page.wait_for_timeout(400)
            res["closed"] = page.get_by_role("menu").count() == 0
            res["focusBack"] = page.evaluate(FOCUS_NAME)
        report["menu"] = res
        print("• меню", res, flush=True)
        ctx.close()
    browser.close()

with open(f"{OUT}/a11y.json", "w") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
