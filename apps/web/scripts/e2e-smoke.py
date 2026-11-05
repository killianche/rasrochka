# Короткая сквозная проверка демо перед отчётом (скил webapp-testing, Playwright):
# вход по каждой ссылке, главные разделы роли, нет ошибок в консоли. 390 px.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/e2e-smoke.py [кабинет] [приложение] [сайт]
# Сам сценарий удаления аккаунта меняет данные — он в shots-cycle-9.mjs.
# Данные не меняет: только открывает экраны. Код выхода 1 — есть сбой.
import json
import sys

from playwright.sync_api import sync_playwright

K = sys.argv[1] if len(sys.argv) > 1 else "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = sys.argv[2] if len(sys.argv) > 2 else "https://rasrochka-klient.217-177-75-68.sslip.io"
S = sys.argv[3] if len(sys.argv) > 3 else "https://rasrochka-sait.217-177-75-68.sslip.io"

# Ссылка входа → что должно быть на первом экране и какие разделы пройти.
CABINET = {
    # Цикл 8: «Просят отсрочку» (E1.10) — после ночного сброса заявление Цечоева открыто.
    "owner-electronics": ("Просят отсрочку", ["/contracts", "/clients", "/cash", "/staff"]),
    "seller": ("магазин", []),
    "cashier": ("Сегодня", ["/contracts", "/cash"]),
    "viewer": ("Сегодня", ["/contracts", "/clients"]),
    "owner-furniture": ("Сегодня", ["/contracts"]),
    "owner-review": ("проверке", []),
    "owner-big": ("Просят отсрочку", ["/contracts", "/cash"]),
    "new": ("магазин", []),
    "invited": ("пригласили", []),
    # «Люди» и аудит (1.20, цикл 8).
    "admin": ("Магазины", ["/admin/people", "/admin/audit"]),
}
CLIENT = {
    "buyer": "Рассрочки",
    # «Мне сейчас трудно платить» в плашке просрочки (E1.10).
    "buyer-overdue": "Мне сейчас трудно платить",
    "buyer-two-stores": "Рассрочки",
    "buyer-closed": "Все рассрочки оплачены",
    # Новый человек: сначала «Правила и обработка данных» (цикл 9), рассрочек нет.
    "buyer-new": "Правила и обработка данных",
    "buyer-confirm": "",
    # Удалит аккаунт (1.22): сам сценарий удаления — shots-cycle-9.mjs.
    "buyer-delete": "Рассрочки",
}
# Сайт (1.21): адрес → что должно быть на странице.
SITE = {
    "/": "Покупателям",
    "/how/": "Как это работает",
    "/terms/": "черновик",
    "/privacy/": "черновик",
    "/consent/": "черновик",
    "/support/": "Поддержка",
    "/delete/": "Удаление аккаунта",
}
# Вход сразу на страницу (цикл 10): ?to= — договор номером, клиент фамилией; чужой сайт — нет.
DEEP = [
    (f"{K}/demo/owner-electronics?to=/contracts/{{contract:Т-000017}}/change/restructure", "Сколько платежей", K),
    (f"{K}/demo/owner-electronics?to=/contracts/new?client={{client:Галаев}}", "Не оформлять", K),
    (f"{K}/demo/owner-electronics?to=/clients", "Сначала трудные", K),
    (f"{K}/demo/owner-electronics?to=/.//evil.example", "", K),
    (f"{K}/demo/owner-electronics?to=//evil.example", "", K),
    (f"{C}/demo/buyer-overdue?to=/contract/{{contract:А-000008}}", "Как оплатить", C),
    (f"{C}/demo/buyer-new?to=/.//evil.example", "", C),
]
# Ответы, которые экран ждёт и показывает сам (не сбой): ссылка → текст ошибки консоли.
EXPECTED_ERRORS = {"buyer-new": "status of 403"}

report = []


def check(page, url, expect, visits=()):
    errors = []
    allowed = EXPECTED_ERRORS.get(url.split("?", 1)[0].rsplit("/", 1)[-1])
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    status = "ok"
    try:
        page.goto(url, wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(800)
        body = page.inner_text("body")
        if expect and expect.lower() not in body.lower():
            status = f"нет «{expect}» на первом экране: {body[:160]!r}"
        # 390 px: прокрутки вбок нет (цикл 10, постоянное правило «дизайн идеален»).
        sw = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        if sw[0] > sw[1]:
            status = f"прокрутка вбок {sw[0]} > {sw[1]}"
        for path in visits:
            base = url.split("/demo/")[0]
            page.goto(base + path, wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(500)
            if page.locator("main h1").count() == 0:
                status = f"{path}: нет заголовка"
    except Exception as e:  # noqa: BLE001 — отчёт, а не остановка на первом сбое
        status = f"сбой: {e}"
    errors = [e for e in errors if not (allowed and allowed in e)]
    report.append({"url": url, "status": status, "consoleErrors": errors})


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for who, (expect, visits) in CABINET.items():
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="ru-RU")
        check(ctx.new_page(), f"{K}/demo/{who}", expect, visits)
        ctx.close()
    for who, expect in CLIENT.items():
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="ru-RU")
        check(ctx.new_page(), f"{C}/demo/{who}", expect)
        ctx.close()
    for scheme in ("light", "dark"):
        for path, expect in SITE.items():
            ctx = browser.new_context(
                viewport={"width": 390, "height": 844}, locale="ru-RU", color_scheme=scheme
            )
            check(ctx.new_page(), f"{S}{path}", expect)
            ctx.close()
    for url, expect, origin in DEEP:
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="ru-RU")
        page = ctx.new_page()
        check(page, url, expect)
        if not page.url.startswith(origin):
            report[-1]["status"] = f"ушли на чужой адрес: {page.url}"
        ctx.close()
    browser.close()

print(json.dumps(report, ensure_ascii=False, indent=2))
bad = [r for r in report if r["status"] != "ok" or r["consoleErrors"]]
print(f"\nпроверено {len(report)} ссылок, с замечаниями: {len(bad)}")
sys.exit(1 if bad else 0)
