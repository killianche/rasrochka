# Снимки всех форм кабинета, админки и приложения покупателя (цикл 10, «Поля и
# формы»): 390 px (Chromium с эмуляцией iPhone: 390×844, Safari UA, касания,
# масштаб 3) и ПК 1440; главные — и в тёмной теме. Заодно меряет на каждой
# странице: нет горизонтальной прокрутки (scrollWidth <= clientWidth), все
# однострочные поля одной высоты, ни одно поле не выходит за свой контейнер.
# Данные не меняет: окна открываются и закрываются без отправки.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/shots-forms.py <папка> [кабинет] [приложение]
# Код выхода 1 — есть нарушение меры (для «после»; «до» снимается с --no-fail).
import json
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
NO_FAIL = "--no-fail" in sys.argv
ONLY = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
OUT = os.path.abspath(args[0] if args else "docs/shots/2026-11-05-forms-after")
K = args[1] if len(args) > 1 else "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = args[2] if len(args) > 2 else "https://rasrochka-klient.217-177-75-68.sslip.io"
os.makedirs(OUT, exist_ok=True)


def sql(q):
    out = subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return out


def contract(number):
    return sql(f"select id from contracts where number = '{number}' and org_id = (select id from orgs where name = 'Электроника Назрань')")


def person(last):
    return sql(f"select p.id from persons p join org_clients oc on oc.person_id = p.id join orgs o on o.id = oc.org_id where o.name = 'Электроника Назрань' and p.last_name = '{last}' limit 1")


T17 = contract("Т-000017")  # перенос со снимка владельца: просрочка и заявление
A8 = contract("А-000008")  # у покупательницы с просрочкой (Евлоева)
CL = person("Цечоев")
STOP = person("Галаев")  # «Не оформлять» в «Электронике» (сид, цикл 10)
ORG = sql("select id from orgs where name = 'Мебель Магас'")
ADMIN_PERSON = sql("select id from persons where last_name = 'Котиев' limit 1")

# Мера страницы: прокрутка вбок, высоты полей, поле за краем своего контейнера.
MEASURE = """() => {
  const de = document.documentElement;
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const fields = [...document.querySelectorAll('input, select, textarea, [data-field-control]')]
    .filter((el) => !['checkbox','radio','hidden','file','range'].includes(el.type) && vis(el))
    .filter((el) => !el.closest('[data-otp], [data-slot=input-otp], [data-measure-skip]'))
    // Поле внутри коробки (дата, счётчик, «₽») — мерим коробку, а не сам ввод.
    .filter((el) => el.matches('[data-field-control]') || !el.closest('[data-field-control]'));
  const single = fields.filter((el) => el.tagName !== 'TEXTAREA');
  const heights = [...new Set(single.map((el) => Math.round(el.getBoundingClientRect().height)))];
  const out = [];
  for (const el of fields) {
    const r = el.getBoundingClientRect();
    let p = el.parentElement;
    while (p && getComputedStyle(p).display === 'contents') p = p.parentElement;
    const pr = p.getBoundingClientRect();
    if (r.right > pr.right + 1 || r.left < pr.left - 1 || r.right > de.clientWidth + 1)
      out.push((el.id || el.name || el.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right) + ' в ' + Math.round(pr.left) + '..' + Math.round(pr.right));
  }
  // Включённые поля одного фона: серое «как выключенное» поле — дефект (цикл 10).
  const enabled = single.filter((el) => !el.disabled && !el.hasAttribute('readonly')
    && !(el.matches('[data-field-control]') && el.querySelector(':disabled')));
  const fills = [...new Set(enabled.map((el) => getComputedStyle(el).backgroundColor))];
  const small = fields.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
    .map((el) => (el.id || el.tagName) + ' ' + getComputedStyle(el).fontSize);
  return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, fields: fields.length,
    heights, fills, overflow: out, smallFont: small };
}"""

facts = {"pages": {}, "errors": []}


def wait_ready(page):
    page.wait_for_load_state("networkidle", timeout=45_000)
    page.wait_for_timeout(700)


def shot(page, name, width):
    m = page.evaluate(MEASURE)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=True)
    bad = []
    if m["scrollWidth"] > m["clientWidth"]:
        bad.append(f"прокрутка вбок {m['scrollWidth']} > {m['clientWidth']}")
    if len(m["heights"]) > 1:
        bad.append(f"поля разной высоты {m['heights']}")
    if len(m["fills"]) > 1:
        bad.append(f"поля разного фона {m['fills']}")
    if m["overflow"]:
        bad.append("поле за краем: " + "; ".join(m["overflow"]))
    if width == 390 and m["smallFont"]:
        bad.append("шрифт поля < 16: " + "; ".join(m["smallFont"]))
    facts["pages"][name] = {**m, "problems": bad}
    print("•", name, "—", "; ".join(bad) if bad else "ок", flush=True)


def click(page, role, name):
    page.get_by_role(role, name=name).first.click()
    page.wait_for_timeout(600)


# Что снимать: имя → (вход, путь, действие после загрузки, темы).
def open_accept(page):
    click(page, "button", "Принять платёж")


def open_reverse(page):
    click(page, "button", "Сторно")


def open_bulk(page):
    page.get_by_role("checkbox").nth(1).check()
    page.get_by_role("checkbox").nth(2).check()
    click(page, "button", "Изменить цену")


def open_decline(page):
    click(page, "button", "Отказать")


def pick_store(page):
    # Продавец без выбранного магазина: выбор магазина → «Электроника Назрань».
    link = page.get_by_text("Электроника Назрань").first
    if link.count():
        link.click()
        page.wait_for_timeout(1200)


def filter_v(page):
    page.locator("label").filter(has=page.locator("[class*=size-mark-sm]")).nth(2).click()
    page.wait_for_timeout(900)


def open_invite(page):
    btn = page.get_by_role("button", name="Пригласить")
    if btn.count():
        btn.first.click()
        page.wait_for_timeout(500)


CAB = "owner-electronics"
TARGETS = [
    # Формы.
    ("restructure", CAB, f"/contracts/{T17}/change/restructure", None, ("light", "dark")),
    ("early-payoff", CAB, f"/contracts/{T17}/change/early_payoff", None, ("light",)),
    ("return", CAB, f"/contracts/{T17}/change/return", None, ("light",)),
    ("forgive", CAB, f"/contracts/{T17}/change/forgive", None, ("light",)),
    ("contract-new", CAB, "/contracts/new", None, ("light", "dark")),
    ("client-new", CAB, "/clients/new", None, ("light",)),
    ("accept", CAB, f"/contracts/{T17}", open_accept, ("light", "dark")),
    ("reverse", CAB, f"/contracts/{T17}", open_reverse, ("light",)),
    ("staff", CAB, "/staff", open_invite, ("light",)),
    ("tariff", CAB, "/tariffs/new", None, ("light",)),
    ("product", CAB, "/products/new", None, ("light",)),
    ("import", CAB, "/products/import", None, ("light",)),
    ("bulk-price", CAB, "/products", open_bulk, ("light",)),
    ("calculator", CAB, "/calculator", None, ("light",)),
    ("contracts-filters", CAB, "/contracts", None, ("light",)),
    ("payment-details", CAB, "/payment-details", None, ("light",)),
    ("hardship-decline", CAB, "/today", open_decline, ("light",)),
    ("register", "new", "/register", None, ("light",)),
    ("admin-orgs", "admin", "/admin/orgs", None, ("light",)),
    ("admin-org", "admin", f"/admin/orgs/{ORG}", None, ("light",)),
    ("admin-people", "admin", "/admin/people", None, ("light",)),
    # Экраны.
    ("contract-card", CAB, f"/contracts/{T17}", None, ("light", "dark")),
    ("today", CAB, "/today", None, ("light", "dark")),
    ("client-card", CAB, f"/clients/{CL}", None, ("light",)),
    ("clients", CAB, "/clients", None, ("light",)),
    ("cash", CAB, "/cash", None, ("light",)),
    # Этап 2: буквы и «Не оформлять».
    ("clients-filter-v", CAB, "/clients", filter_v, ("light",)),
    ("client-stop", CAB, f"/clients/{STOP}", None, ("light", "dark")),
    ("contract-new-stop-owner", CAB, f"/contracts/new?client={STOP}", None, ("light",)),
    ("contract-new-stop-seller", "seller", f"/contracts/new?client={STOP}", None, ("light",)),
    ("admin-overview", "admin", "/admin", None, ("light",)),
]
BUYER = [
    ("buyer-home", "buyer-overdue", "/", ("light", "dark")),
    ("buyer-profile", "buyer-two-stores", "/profile", ("light",)),
    ("buyer-contract", "buyer-overdue", "contract", ("light", "dark")),
]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    iphone = {**p.devices["iPhone 13"], "locale": "ru-RU", "reduced_motion": "reduce"}
    desktop = {"viewport": {"width": 1440, "height": 900}, "locale": "ru-RU", "reduced_motion": "reduce"}
    sessions = {}

    def ctx_for(who, width, scheme, base):
        key = (who, width, scheme, base)
        if key not in sessions:
            ctx = browser.new_context(**(iphone if width == 390 else desktop), color_scheme=scheme)
            page = ctx.new_page()
            page.on("pageerror", lambda e: facts["errors"].append(str(e)))
            page.goto(f"{base}/demo/{who}", wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(1200)
            if who == "seller":
                pick_store(page)
            sessions[key] = page
        return sessions[key]

    for name, who, path, action, schemes in TARGETS:
        if ONLY and ONLY not in name:
            continue
        for scheme in schemes:
            for width in (390, 1440):
                tag = f"{name}-{width}" + ("-dark" if scheme == "dark" else "")
                try:
                    page = ctx_for(who, width, scheme, K)
                    page.goto(K + path, wait_until="networkidle", timeout=45_000)
                    wait_ready(page)
                    if action:
                        action(page)
                    shot(page, tag, width)
                except Exception as e:  # noqa: BLE001 — отчёт по всем, а не стоп на первом
                    facts["pages"][tag] = {"problems": [f"сбой: {str(e)[:200]}"]}
                    print("•", tag, "— сбой", str(e)[:160], flush=True)
    for name, who, path, schemes in BUYER:
        if ONLY and ONLY not in name:
            continue
        for scheme in schemes:
            for width in (390, 1440):
                tag = f"{name}-{width}" + ("-dark" if scheme == "dark" else "")
                try:
                    page = ctx_for(who, width, scheme, C)
                    page.goto(C + (f"/contract/{A8}" if path == "contract" else path),
                              wait_until="networkidle", timeout=45_000)
                    wait_ready(page)
                    shot(page, tag, width)
                except Exception as e:  # noqa: BLE001
                    facts["pages"][tag] = {"problems": [f"сбой: {str(e)[:200]}"]}
                    print("•", tag, "— сбой", str(e)[:160], flush=True)
    browser.close()

bad = {k: v["problems"] for k, v in facts["pages"].items() if v["problems"]}
facts["summary"] = {"pages": len(facts["pages"]), "withProblems": len(bad)}
with open(f"{OUT}/facts.json", "w") as f:
    json.dump(facts, f, ensure_ascii=False, indent=2)
print(f"\nснято {len(facts['pages'])}, с замечаниями {len(bad)}, ошибок страницы {len(facts['errors'])}")
sys.exit(1 if bad and not NO_FAIL else 0)
