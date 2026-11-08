# Главные задачи каждой роли (цикл 11, угол А «Сколько читать, листать и
# нажимать»): проходит задачу по демо-ссылке, считает нажатия, на каждом экране
# меряет длину в экранах телефона (scrollHeight / 844) и сколько строк текста
# стоит выше ответа; снимает каждый экран на 390 px (эмуляция iPhone) и 1440,
# «Сегодня» и обзор админки — и в тёмной теме. Данные не меняет: последнее
# нажатие («Принять 6 000 ₽», «Подтвердить») считается, но не делается.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/tasks-cycle-11.py <папка>
import json
import os
import sys

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
OUT = os.path.abspath(args[0] if args else "docs/shots/2026-11-06-before")
K = "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = "https://rasrochka-klient.217-177-75-68.sslip.io"
os.makedirs(OUT, exist_ok=True)

# Строки текста выше ответа: каждая строка текстового узла — один прямоугольник.
MEASURE = """(answer) => {
  const de = document.documentElement;
  // Самый глубокий видимый элемент с текстом ответа.
  const target = answer ? [...document.querySelectorAll('body *')].filter((el) =>
    (el.textContent || '').includes(answer) && el.getBoundingClientRect().height > 0
    && ![...el.children].some((c) => (c.textContent || '').includes(answer))).at(0) : null;
  const answerTop = target ? target.getBoundingClientRect().bottom + scrollY : null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const tops = new Set();
  let n;
  while ((n = walker.nextNode())) {
    if (!n.textContent.trim()) continue;
    const s = getComputedStyle(n.parentElement);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      if (b.width < 1 || b.height < 1) continue;
      const top = Math.round(b.top + scrollY);
      if (answerTop === null || top < answerTop) tops.add(Math.round(b.left / 40) + ':' + top);
    }
  }
  return { screens: Math.round((de.scrollHeight / innerHeight) * 10) / 10,
    scrollWidth: de.scrollWidth, clientWidth: de.clientWidth,
    linesToAnswer: answerTop === null ? null : tops.size,
    answerScreens: answerTop === null ? null : Math.round((answerTop / innerHeight) * 10) / 10,
    answerFound: answer ? answerTop !== null : null };
}"""


def wait_ready(page):
    page.wait_for_load_state("networkidle", timeout=45_000)
    page.wait_for_timeout(900)


# Шаг: ("goto", путь) — вход по ссылке, 0 нажатий; ("click", роль, имя) — 1;
# ("fill", подпись, текст) — набор, 0; ("tap", роль, имя) — последнее нажатие,
# считается и не делается; ("shot", имя, ответ) — замер и снимок экрана.
TASKS = [
    ("owner-morning", "owner-big", K, "Владелец утром: что сегодня, кому звонить", [
        ("goto", "/today"),
        ("shot", "today-owner-big", "С кого начинать"),
    ]),
    ("owner-electronics", "owner-electronics", K, "Владелец «Электроники»: что сегодня", [
        ("goto", "/today"),
        ("shot", "today-owner-el", "Просрочено сейчас"),
    ]),
    ("seller-accept", "seller", K, "Продавец: принять платёж у человека в магазине", [
        ("goto", "/contracts"),
        ("fill", "Найти договор", "Евлоева"),
        ("shot", "seller-contracts-search", "Евлоева"),
        ("click", "link", "Евлоева"),
        ("shot", "seller-contract", "Принять платёж"),
        ("click", "button", "Принять платёж"),
        ("shot", "seller-accept-dialog", "Принять "),
        ("tap", "button", "Принять "),
    ]),
    ("cashier-close", "cashier", K, "Кассир: закрыть день", [
        ("goto", "/today"),
        ("shot", "today-cashier", "Итог дня"),
        ("click", "link", "Касса"),
        ("shot", "cash", "По сотрудникам"),
    ]),
    ("viewer-check", "viewer", K, "Наблюдатель: всё ли в порядке", [
        ("goto", "/today"),
        ("shot", "today-viewer", "Просрочено сейчас"),
    ]),
    ("restructure", "owner-electronics", K, "Отсрочка (форма)", [
        ("goto", "contract:Т-000017:/change/restructure"),
        ("shot", "restructure", "Разбить остаток"),
    ]),
    ("payment-details", "owner-electronics", K, "Как вам платят (форма)", [
        ("goto", "/payment-details"),
        ("shot", "payment-details", None),
    ]),
    ("buyer-pay", "buyer-overdue", C, "Покупатель: сколько и когда платить, оплатить", [
        ("goto", "/"),
        ("shot", "buyer-home", "₽"),
        ("click", "text", "Как оплатить"),
        ("shot", "buyer-how-to-pay", "Я оплатил"),
        ("tap", "button", "Я оплатил"),
    ]),
    ("admin-new-store", "admin", K, "Админ: проверить новый магазин", [
        ("goto", "/admin"),
        ("shot", "admin-overview", "Ждёт решения"),
        ("click", "link", "Заявки магазинов"),
        ("shot", "admin-orgs-pending", "Дом и уют"),
        ("click", "link", "Дом и уют"),
        ("shot", "admin-org", "Подтвердить магазин"),
        ("tap", "button", "Подтвердить магазин"),
    ]),
    ("admin-person", "admin", K, "Админ: найти человека по звонку", [
        ("goto", "/admin/people"),
        ("fill", "Номер или ФИО", "Евлоева"),
        ("shot", "admin-people-search", "Евлоева"),
    ]),
    ("admin-audit", "admin", K, "Админ: журнал", [
        ("goto", "/admin/audit"),
        ("shot", "admin-audit", None),
    ]),
    # Этапы 2–3 (снимки «после»): прогноз, выгрузка, справка «Долга нет», проверка.
    ("forecast", "owner-big", K, "Владелец: прогноз поступлений", [
        ("goto", "/today"),
        ("click", "link", "Подробнее"),
        ("shot", "forecast", "По неделям"),
    ]),
    ("cash-export", "owner-big", K, "Владелец: выгрузка для бухгалтера", [
        ("goto", "/cash"),
        ("shot", "cash-owner", "Выгрузить за месяц"),
        ("click", "button", "Выгрузить за месяц"),
        ("shot", "cash-export-dialog", "Скачать файл"),
        ("tap", "button", "Скачать файл"),
    ]),
    ("payoff-store", "owner-furniture", K, "Магазин: справка «Долга нет» по закрытому договору", [
        ("goto", "contract@Мебель Магас:А-000002:"),
        ("shot", "contract-closed", "Справка «Долга нет»"),
        ("tap", "button", "Скачать справку"),
    ]),
    ("payoff-check", "owner-big", K, "Проверка справки по коду (без входа)", [
        ("goto", "/proverka"),
        ("shot", "proverka", "Проверить"),
    ]),
    ("payoff-buyer", "buyer-closed", C, "Покупатель: справка на закрытом договоре", [
        ("goto", "client@Мебель Магас:А-000002:"),
        ("shot", "buyer-contract-closed", "Справка «Долга нет»"),
    ]),
]
DARK = {"today-owner-big", "admin-overview", "forecast"}

facts = {"tasks": {}, "errors": [], "console": []}


def contract_path(spec):
    # «contract:НОМЕР:хвост» — id договора «Электроники» из поиска API нельзя без
    # входа; берём из базы демо.
    import subprocess

    # «contract@Магазин:НОМЕР:хвост» — другой магазин; «client@…» — путь приложения покупателя.
    head, number, tail = spec.split(":", 2)
    kind, _, store = head.partition("@")
    store = store or "Электроника Назрань"
    cid = subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c",
         f"select c.id from contracts c join orgs o on o.id = c.org_id where c.number = '{number}' and o.name = '{store}'"],
        capture_output=True, text=True, check=True).stdout.strip()
    return f"/contract/{cid}{tail}" if kind == "client" else f"/contracts/{cid}{tail}"


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    iphone = {**p.devices["iPhone 13"], "viewport": {"width": 390, "height": 844}, "locale": "ru-RU",
              "reduced_motion": "reduce"}
    desktop = {"viewport": {"width": 1440, "height": 900}, "locale": "ru-RU", "reduced_motion": "reduce"}
    for key, who, base, title, steps in TASKS:
        if ONLY and ONLY not in key:
            continue
        for width in (390, 1440):
            for scheme in ("light", "dark"):
                shots = [s for s in steps if s[0] == "shot"]
                if scheme == "dark" and not any(s[1] in DARK for s in shots):
                    continue
                ctx = browser.new_context(**(iphone if width == 390 else desktop), color_scheme=scheme)
                page = ctx.new_page()
                page.on("pageerror", lambda e: facts["errors"].append(str(e)[:200]))
                page.on("console", lambda m: facts["console"].append(m.text[:200]) if m.type == "error" else None)
                rec = {"title": title, "clicks": 0, "screens": [], "problems": []}
                try:
                    page.goto(f"{base}/demo/{who}", wait_until="networkidle", timeout=45_000)
                    page.wait_for_timeout(1200)
                    if who == "seller":
                        store = page.get_by_text("Электроника Назрань").first
                        if store.count():
                            store.click()
                            rec["clicks"] += 1
                            page.wait_for_timeout(1200)
                    for s in steps:
                        if s[0] == "goto":
                            path = contract_path(s[1]) if s[1].startswith(("contract", "client@")) else s[1]
                            page.goto(base + path, wait_until="networkidle", timeout=45_000)
                            wait_ready(page)
                        elif s[0] == "click":
                            loc = page.get_by_text(s[2]).first if s[1] == "text" else \
                                page.get_by_role(s[1], name=s[2]).first
                            loc.scroll_into_view_if_needed(timeout=10_000)
                            loc.click(timeout=10_000)
                            rec["clicks"] += 1
                            wait_ready(page)
                        elif s[0] == "fill":
                            page.get_by_label(s[1]).first.fill(s[2])
                            wait_ready(page)
                        elif s[0] == "tap":
                            loc = page.get_by_role(s[1], name=s[2]).first
                            if not loc.count():
                                rec["problems"].append(f"нет кнопки «{s[2]}»")
                            rec["clicks"] += 1
                        elif s[0] == "shot":
                            if scheme == "dark" and s[1] not in DARK:
                                continue
                            m = page.evaluate(MEASURE, s[2])
                            tag = f"{s[1]}-{width}" + ("-dark" if scheme == "dark" else "")
                            page.screenshot(path=f"{OUT}/{tag}.png", full_page=True)
                            if m["scrollWidth"] > m["clientWidth"]:
                                rec["problems"].append(f"{tag}: прокрутка вбок")
                            rec["screens"].append({"shot": tag, **m})
                            print("•", tag, m, flush=True)
                except Exception as e:  # noqa: BLE001 — отчёт по всем задачам
                    rec["problems"].append(f"сбой: {str(e)[:200]}")
                    print("•", key, width, "— сбой", str(e)[:200], flush=True)
                facts["tasks"][f"{key}-{width}" + ("-dark" if scheme == "dark" else "")] = rec
                ctx.close()
    browser.close()

with open(f"{OUT}/facts.json", "w") as f:
    json.dump(facts, f, ensure_ascii=False, indent=2)
for k, v in facts["tasks"].items():
    print(k, "нажатий", v["clicks"], "экраны", [(s["shot"], s["screens"], s["linesToAnswer"]) for s in v["screens"]],
          v["problems"] or "")
print("ошибок страницы", len(facts["errors"]), "ошибок консоли", len(facts["console"]))
