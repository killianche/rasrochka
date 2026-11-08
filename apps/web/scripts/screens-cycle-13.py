# Экраны по ролям (цикл 13: те же, что в цикле 12, + список договоров и приложение магазина): каждый экран
# по демо-ссылке на 390 px (эмуляция iPhone: 390×844, Safari UA, касания,
# масштаб 3) и 1440, в светлой и тёмной теме. Меряет длину в экранах телефона,
# сколько видимых кнопок и ссылок-действий в рабочей области (без меню разделов)
# и сколько из них залиты фирменным цветом (главные), где на экране стоит ответ
# на вопрос человека. Данные не меняет: ничего не нажимает.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/screens-cycle-13.py <папка> [--only=ключ] [--light]
import json
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
LIGHT_ONLY = "--light" in sys.argv
OUT = os.path.abspath(args[0] if args else "docs/shots/2026-11-08-before")
K = "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = "https://rasrochka-klient.217-177-75-68.sslip.io"
S = "https://rasrochka-sait.217-177-75-68.sslip.io"
B = "https://rasrochka-magazin.217-177-75-68.sslip.io"
os.makedirs(OUT, exist_ok=True)

MEASURE = """(answer) => {
  const de = document.documentElement;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || n.getAttribute('aria-hidden') === 'true') return false;
    }
    return true;
  };
  // Рабочая область: <main> кабинета; в приложении покупателя — всё, кроме панели вкладок.
  const root = document.querySelector('main') || document.body;
  const skip = (el) => el.closest('nav, aside, [role=tablist], [role=navigation]') && !el.closest('main nav[aria-label*="Шаги"]');
  // Фирменный изумруд обеих тем (09 §2.2): залитая им кнопка — главная.
  const brand = ['rgb(0, 122, 92)', 'rgb(0, 168, 126)'];
  const items = [...root.querySelectorAll('button, a[href], [role=button], [role=link], input[type=submit]')]
    .filter((el) => visible(el) && !skip(el));
  const primary = items.filter((el) => {
    const bg = getComputedStyle(el).backgroundColor;
    return brand.includes(bg);
  });
  const names = items.map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40));
  let answerScreens = null;
  if (answer) {
    const target = [...root.querySelectorAll('*')].filter((el) => (el.textContent || '').includes(answer)
      && visible(el) && ![...el.children].some((c) => (c.textContent || '').includes(answer))).at(0);
    if (target) answerScreens = Math.round(((target.getBoundingClientRect().bottom + scrollY) / innerHeight) * 10) / 10;
  }
  // В веб-сборке Expo листается не страница, а внутренний блок — берём самый высокий.
  const scroller = [...document.querySelectorAll('div')].filter((el) => {
    const o = getComputedStyle(el).overflowY;
    return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 4;
  }).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  const height = Math.max(de.scrollHeight, scroller ? scroller.scrollHeight + (innerHeight - scroller.clientHeight) : 0);
  return { screens: Math.round((height / innerHeight) * 10) / 10, height,
    scrollWidth: de.scrollWidth, clientWidth: de.clientWidth,
    actions: items.length, primary: primary.length, names, answerScreens };
}"""


def sql(q):
    return subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True).stdout.strip().splitlines()[0]


def contract_id(store, number):
    return sql(f"select c.id from contracts c join orgs o on o.id = c.org_id where c.number = '{number}' and o.name = '{store}'")


def person_of(store, number):
    return sql(f"select c.person_id from contracts c join orgs o on o.id = c.org_id where c.number = '{number}' and o.name = '{store}'")


def org_id(name):
    return sql(f"select id from orgs where name = '{name}'")


EL = "Электроника Назрань"
# (ключ, демо-вход, база, путь или функция пути, текст ответа на вопрос экрана)
SCREENS = [
    # Магазин
    ("store-today", "owner-big", K, "/today", "Просрочено"),
    ("store-clients", "owner-big", K, "/clients", None),
    ("store-contracts", "owner-big", K, "/contracts", None),
    ("store-client-card", "owner-electronics", K, lambda: f"/clients/{person_of(EL, 'А-000008')}", "₽"),
    ("store-contract", "owner-electronics", K, lambda: f"/contracts/{contract_id(EL, 'А-000008')}", "Принять платёж"),
    ("store-contract-big", "owner-big", K, lambda: f"/contracts/{contract_id('Большой магазин', 'А-000011')}",
     "Принять платёж"),
    ("store-contract-new", "owner-electronics", K, "/contracts/new", None),
    ("store-cash", "owner-big", K, "/cash", None),
    ("store-forecast", "owner-big", K, "/today/forecast", "По неделям"),
    ("store-reports", "owner-big", K, "/reports", None),
    ("store-staff", "owner-big", K, "/staff", None),
    ("store-tariffs", "owner-electronics", K, "/tariffs", None),
    ("store-payment-details", "owner-electronics", K, "/payment-details", None),
    # Покупатель
    ("buyer-home", "buyer-overdue", C, "/", "К оплате"),
    ("buyer-contract", "buyer-overdue", C, lambda: f"/contract/{contract_id(EL, 'А-000008')}", "₽"),
    ("buyer-payments", "buyer-overdue", C, "/payments", None),
    ("buyer-profile", "buyer-overdue", C, "/profile", None),
    ("buyer-confirm", "buyer-overdue", C, lambda: f"/contract/{contract_id(EL, 'А-000002')}/confirm", None),
    ("buyer-closed", "buyer-closed", C, "/", None),
    # Админка
    ("admin-overview", "admin", K, "/admin", "Ждёт решения"),
    ("admin-orgs", "admin", K, "/admin/orgs", None),
    ("admin-org", "admin", K, lambda: f"/admin/orgs/{org_id(EL)}", None),
    ("admin-people", "admin", K, "/admin/people", None),
    ("admin-person", "admin", K, lambda: f"/admin/people/{person_of(EL, 'А-000008')}", None),
    ("admin-audit", "admin", K, "/admin/audit", None),
    # Приложение магазина (цикл 13): вход по демо-ссылке, вкладки
    ("biz-today", "cashier", B, "/", None),
    ("biz-find", "cashier", B, "/find", None),
    ("biz-cash", "cashier", B, "/cash", None),
    ("biz-more", "cashier", B, "/more", None),
    # Сайт
    ("site-home", None, S, "/", None),
]

facts = {"screens": {}, "errors": [], "console": []}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    iphone = {**p.devices["iPhone 13"], "viewport": {"width": 390, "height": 844}, "device_scale_factor": 3,
              "locale": "ru-RU", "reduced_motion": "reduce"}
    desktop = {"viewport": {"width": 1440, "height": 900}, "locale": "ru-RU", "reduced_motion": "reduce"}
    for key, who, base, path, answer in SCREENS:
        if ONLY and ONLY not in key:
            continue
        for width in (390, 1440):
            for scheme in ("light",) if LIGHT_ONLY else ("light", "dark"):
                ctx = browser.new_context(**(iphone if width == 390 else desktop), color_scheme=scheme)
                page = ctx.new_page()
                page.on("pageerror", lambda e, k=key: facts["errors"].append(f"{k}: {str(e)[:200]}"))
                page.on("console", lambda m, k=key: facts["console"].append(f"{k}: {m.text[:200]}")
                        if m.type == "error" else None)
                tag = f"{key}-{width}" + ("-dark" if scheme == "dark" else "")
                try:
                    if who:
                        page.goto(f"{base}/demo/{who}", wait_until="networkidle", timeout=45_000)
                        page.wait_for_timeout(1000)
                    target = path() if callable(path) else path
                    page.goto(base + target, wait_until="networkidle", timeout=45_000)
                    page.wait_for_timeout(1200)
                    m = page.evaluate(MEASURE, answer)
                    if base in (C, B) and m["height"] > page.viewport_size["height"]:
                        # Снимок всего экрана приложения: окно на всю высоту содержимого.
                        size = page.viewport_size
                        page.set_viewport_size({"width": size["width"], "height": min(m["height"], 8000)})
                        page.wait_for_timeout(500)
                        page.screenshot(path=f"{OUT}/{tag}.png")
                        page.set_viewport_size(size)
                    else:
                        page.screenshot(path=f"{OUT}/{tag}.png", full_page=True)
                    facts["screens"][tag] = {"url": page.url, **m}
                    over = " ПРОКРУТКА ВБОК" if m["scrollWidth"] > m["clientWidth"] else ""
                    print("•", tag, "экранов", m["screens"], "действий", m["actions"], "главных", m["primary"],
                          "ответ на", m["answerScreens"], over, flush=True)
                except Exception as e:  # noqa: BLE001 — отчёт по всем экранам
                    facts["screens"][tag] = {"error": str(e)[:200]}
                    print("•", tag, "— сбой", str(e)[:200], flush=True)
                ctx.close()
    browser.close()

with open(f"{OUT}/facts.json", "w") as f:
    json.dump(facts, f, ensure_ascii=False, indent=2)
print("ошибок страницы", len(facts["errors"]), "ошибок консоли", len(facts["console"]))
