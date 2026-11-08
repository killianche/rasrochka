# Угол А цикла 13 «Нет сети и плохая связь»: живой проход по демо. Для каждого
# экрана — что видит человек, когда сеть пропала после загрузки (set_offline),
# на «плохом 3G» (CDP: задержка 400 мс, 50 КБ/с), когда сервер ответил 500 / 429
# или молчит; возвращается ли экран сам, когда сеть появилась; не выкидывает ли
# на вход. Деньги: приём платежа без сети, «ответ потерян» (сервер принял,
# ответ не дошёл) и повтор, двойное нажатие на медленной сети — сколько платежей
# появилось в базе и с каким Idempotency-Key. Меняет демо-данные (принимает
# платежи на «Электронике») — после прохода нужен ночной сброс или reset.sh.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/net-cycle-13.py <папка> [--only=ключ]
import json
import os
import re
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
ONLY_KEYS = ONLY.split(",") if ONLY else None


def wanted(key):
    return ONLY_KEYS is None or any(k in key for k in ONLY_KEYS)
OUT = os.path.abspath(args[0] if args else "docs/shots/2026-11-08-before/net")
K = "https://rasrochka-kabinet.217-177-75-68.sslip.io"
C = "https://rasrochka-klient.217-177-75-68.sslip.io"
S = "https://rasrochka-sait.217-177-75-68.sslip.io"
EL = "Электроника Назрань"
os.makedirs(OUT, exist_ok=True)


def sql(q):
    out = subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True).stdout.strip().splitlines()
    return out[0] if out else ""


def contract_id(store, number):
    return sql(f"select c.id from contracts c join orgs o on o.id = c.org_id where c.number = '{number}' and o.name = '{store}'")


def payments_of(cid):
    return int(sql(f"select count(*) from payments where contract_id = '{cid}'"))


# Что на экране: плашка «нет сети», скелетон, ошибка с «Повторить», нули в суммах, вход.
OBSERVE = """() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const text = (document.querySelector('main') || document.body).innerText || '';
  const status = [...document.querySelectorAll('[role=status],[role=alert]')].filter(vis)
    .map((e) => e.innerText.trim()).filter(Boolean);
  const buttons = [...document.querySelectorAll('button,[role=button]')].filter(vis)
    .map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()).filter(Boolean);
  return {
    url: location.pathname,
    banners: status.slice(0, 4).map((s) => s.slice(0, 120)),
    skeleton: !!document.querySelector('[data-slot=skeleton], .animate-pulse, [data-testid=screen-skeleton]'),
    retry: buttons.some((b) => /Повторить/.test(b)),
    zeroRub: /(^|\\s)0 ₽/.test(text),
    english: /Failed to fetch|NetworkError|TypeError|Load failed/.test(document.body.innerText),
    excerpt: text.replace(/\\s+/g, ' ').slice(0, 220),
  };
}"""

facts = {}


def note(key, value):
    facts[key] = value
    print("•", key, json.dumps(value, ensure_ascii=False)[:600], flush=True)
    with open(f"{OUT}/net.json", "w") as f:  # после каждого шага: сбой не теряет сделанное
        json.dump(facts, f, ensure_ascii=False, indent=2)


def slow(page):
    cdp = page.context.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {
        "offline": False, "latency": 400, "downloadThroughput": 50_000, "uploadThroughput": 25_000})
    return cdp


def poke(page):
    # Человек вернулся к вкладке: TanStack перечитывает данные по фокусу окна.
    page.evaluate("window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange'))")


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    iphone = {**p.devices["iPhone 13"], "viewport": {"width": 390, "height": 844}, "device_scale_factor": 2,
              "locale": "ru-RU", "reduced_motion": "reduce"}

    def ctx_for(base, who):
        ctx = browser.new_context(**iphone)
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)[:160]))
        if who:
            page.goto(f"{base}/demo/{who}", wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(800)
        return ctx, page, errs

    def screen(key, base, who, path, nav_to=None, api=r"/v1/(org|me)/"):
        """Сеть пропала после загрузки, переход в незагруженный раздел, сеть вернулась; 500, 429, молчание; 3G."""
        if not wanted(key):
            return
        res = {}
        ctx, page, errs = ctx_for(base, who)
        page.goto(base + path, wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1200)
        ctx.set_offline(True)
        poke(page)
        page.wait_for_timeout(2500)
        res["offline_cached"] = page.evaluate(OBSERVE)
        page.screenshot(path=f"{OUT}/{key}-offline.png")
        if nav_to:
            # Переход внутри приложения (без перезагрузки): ссылка, если видна, иначе роутер по адресу.
            link = page.locator(f"a[href='{nav_to}']")
            if link.count() and link.first.is_visible():
                link.first.click()
            else:
                page.evaluate(f"history.pushState(null, '', '{nav_to}'); dispatchEvent(new PopStateEvent('popstate'))")
            page.wait_for_timeout(3000)
            res["offline_new_section"] = page.evaluate(OBSERVE)
            page.screenshot(path=f"{OUT}/{key}-offline-new.png")
        ctx.set_offline(False)
        page.wait_for_timeout(5000)
        res["back_online"] = page.evaluate(OBSERVE)
        page.screenshot(path=f"{OUT}/{key}-online-again.png")
        ctx.close()
        # Сервер ответил 500 / 429 / молчит — на основной запрос экрана.
        for mode in ("500", "429", "hang"):
            ctx, page, errs2 = ctx_for(base, who)

            def handler(route, _request=None, mode=mode):
                if route.request.method != "GET":
                    return route.continue_()
                if mode == "hang":
                    return None  # не отвечаем вовсе
                body = json.dumps({"error": {"code": "internal" if mode == "500" else "rate_limited",
                                             "message": "test"}})
                headers = {"content-type": "application/json", **({"retry-after": "30"} if mode == "429" else {})}
                return route.fulfill(status=int(mode), body=body, headers=headers)

            page.route(re.compile(api), handler)
            page.goto(base + path, wait_until="commit", timeout=45_000)
            page.wait_for_timeout(25_000 if mode == "hang" else 6000)
            res[f"server_{mode}"] = page.evaluate(OBSERVE)
            page.screenshot(path=f"{OUT}/{key}-{mode}.png")
            ctx.close()
        # Плохой 3G: сколько ждать до содержимого.
        ctx, page, errs3 = ctx_for(base, who)
        slow(page)
        t0 = time.time()
        page.goto(base + path, wait_until="commit", timeout=90_000)
        page.wait_for_timeout(1500)
        res["slow_1_5s"] = page.evaluate(OBSERVE)
        page.screenshot(path=f"{OUT}/{key}-3g-1s.png")
        try:
            page.wait_for_load_state("networkidle", timeout=90_000)
        except Exception:  # noqa: BLE001
            pass
        res["slow_idle_s"] = round(time.time() - t0, 1)
        res["slow_end"] = page.evaluate(OBSERVE)
        ctx.close()
        res["page_errors"] = errs + errs2 + errs3
        note(key, res)

    # ------------------------------------------------------------------ экраны
    screen("cab-today", K, "owner-big", "/today", nav_to="/clients")
    screen("cab-clients", K, "owner-big", "/clients", nav_to="/contracts")
    cid8 = contract_id(EL, "А-000008")
    screen("cab-contract", K, "owner-electronics", f"/contracts/{cid8}", nav_to="/cash")
    screen("cab-cash", K, "owner-big", "/cash", nav_to="/today/forecast")
    screen("buyer-home", C, "buyer-overdue", "/", api=r"/v1/me/")
    screen("buyer-contract", C, "buyer-overdue", f"/contract/{cid8}", api=r"/v1/me/")

    # ------------------------------------------------------------------ шаг подписи договора
    if wanted("cab-sign"):
        draft = sql(f"select c.id from contracts c join orgs o on o.id=c.org_id where o.name='{EL}' and c.status='draft' limit 1")
        ctx, page, errs = ctx_for(K, "owner-electronics")
        page.goto(f"{K}/contracts/new?draft={draft}&step=review", wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1500)
        before = page.evaluate(OBSERVE)
        ctx.set_offline(True)
        page.wait_for_timeout(800)
        offline_view = page.evaluate(OBSERVE)
        main = page.locator("main form button[type=submit], main section button").filter(has_text=re.compile("Подпис|Распечат|Дальше|Оформ"))
        pressed = None
        if main.count():
            pressed = main.first.inner_text()
            main.first.click()
            page.wait_for_timeout(2500)
        after = page.evaluate(OBSERVE)
        page.screenshot(path=f"{OUT}/cab-sign-offline.png")
        ctx.set_offline(False)
        page.wait_for_timeout(4000)
        note("cab-sign", {"draft": draft, "before": before, "offline": offline_view, "pressed": pressed,
                          "after_press": after, "back_online": page.evaluate(OBSERVE), "errors": errs})
        ctx.close()

    # ------------------------------------------------------------------ деньги: «Принять платёж»
    def open_accept(page, cid):
        page.goto(f"{K}/contracts/{cid}", wait_until="networkidle", timeout=45_000)
        page.wait_for_timeout(1000)
        page.get_by_role("button", name="Принять платёж").first.click()
        page.wait_for_timeout(800)
        return page.get_by_role("button", name=re.compile(r"^(Принять \d|Повторить)"))

    def keys_of(page):
        seen = []
        page.on("request", lambda r: seen.append(r.headers.get("idempotency-key"))
                if r.method == "POST" and "/payments" in r.url else None)
        return seen

    if wanted("money"):
        cid = contract_id(EL, "А-000004")
        # 1. Без сети: нажал «Принять» — что видно, сохранилась ли сумма, что после возврата сети.
        ctx, page, errs = ctx_for(K, "owner-electronics")
        n0 = payments_of(cid)
        keys = keys_of(page)
        btn = open_accept(page, cid)
        amount_before = page.locator("dialog[open] input[inputmode=decimal]").input_value()
        ctx.set_offline(True)
        btn.first.click()
        page.wait_for_timeout(2000)
        off = page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,300)")
        page.screenshot(path=f"{OUT}/money-accept-offline.png")
        amount_after = page.locator("dialog[open] input[inputmode=decimal]").input_value()
        ctx.set_offline(False)
        page.wait_for_timeout(2500)
        label_back = btn.first.inner_text() if btn.count() else None
        btn.first.click()
        page.wait_for_timeout(3000)
        done = page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,200)")
        note("money-offline", {"amount_before": amount_before, "amount_after_error": amount_after,
                               "dialog_offline": off, "button_when_back": label_back, "after_retry": done,
                               "payments_added": payments_of(cid) - n0, "keys": keys, "errors": errs})
        ctx.close()

        # 2. Сервер принял, ответ потерян — повтор тем же ключом не даёт второго платежа.
        ctx, page, errs = ctx_for(K, "owner-electronics")
        n0 = payments_of(cid)
        keys = keys_of(page)
        btn = open_accept(page, cid)

        def lose(route, _request=None):
            route.fetch()  # запрос дошёл до сервера и выполнен
            route.abort("connectionreset")

        page.route(re.compile(r"/v1/org/contracts/[^/]+/payments$"), lose)
        btn.first.click()
        page.wait_for_timeout(3000)
        lost = page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,300)")
        page.screenshot(path=f"{OUT}/money-lost-response.png")
        page.unroute(re.compile(r"/v1/org/contracts/[^/]+/payments$"))
        btn.first.click()
        page.wait_for_timeout(3000)
        retry = page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,200)")
        note("money-lost-response", {"dialog_after_loss": lost, "after_retry": retry,
                                     "payments_added": payments_of(cid) - n0, "keys": keys,
                                     "same_key": len(set(keys)) == 1, "errors": errs})
        ctx.close()

        # 3. Двойное нажатие на медленной сети.
        ctx, page, errs = ctx_for(K, "owner-electronics")
        n0 = payments_of(cid)
        keys = keys_of(page)
        btn = open_accept(page, cid)
        slow(page)
        btn.first.dblclick()
        btn.first.click(force=True, timeout=2000) if btn.count() else None
        page.wait_for_timeout(9000)
        note("money-double-tap", {"posts": len(keys), "distinct_keys": len(set(keys)),
                                  "payments_added": payments_of(cid) - n0,
                                  "dialog": page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,160)"),
                                  "errors": errs})
        ctx.close()

        # 4. Сервер ответил 500 на приём — не «Принято».
        ctx, page, errs = ctx_for(K, "owner-electronics")
        n0 = payments_of(cid)
        btn = open_accept(page, cid)
        page.route(re.compile(r"/v1/org/contracts/[^/]+/payments$"),
                   lambda r, _q=None: r.fulfill(status=500, body='{"error":{"code":"internal","message":"x"}}',
                                       headers={"content-type": "application/json"}))
        btn.first.click()
        page.wait_for_timeout(2500)
        note("money-500", {"dialog": page.evaluate("() => document.querySelector('dialog[open]')?.innerText.replace(/\\s+/g,' ').slice(0,300)"),
                           "payments_added": payments_of(cid) - n0, "errors": errs})
        page.screenshot(path=f"{OUT}/money-500.png")
        ctx.close()

    # ------------------------------------------------------------------ покупатель: «Я оплатил», «Трудно платить»
    if wanted("buyer-forms"):
        for form, path, submit in (("claim", f"/contract/{cid8}/claim", "Отправить магазину"),
                                   ("hardship", f"/contract/{cid8}/hardship", "Отправить магазину")):
            ctx, page, errs = ctx_for(C, "buyer-overdue")
            page.goto(C + path, wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(1500)
            # Заполнить, что можно: первую причину/способ и комментарий.
            radios = page.get_by_role("radio")
            if radios.count():
                radios.first.click()
            boxes = page.locator("textarea, input:not([type=hidden])")
            typed = None
            for i in range(boxes.count()):
                b = boxes.nth(i)
                if b.get_attribute("inputmode") in ("decimal", "numeric") or b.evaluate("e => e.tagName") == "TEXTAREA":
                    if not b.input_value():
                        b.fill("Проверка связи" if b.evaluate("e => e.tagName") == "TEXTAREA" else "100")
                    typed = b.input_value()
            ctx.set_offline(True)
            page.wait_for_timeout(600)
            sent = page.get_by_role("button", name=submit)
            if sent.count():
                sent.first.click()
            page.wait_for_timeout(2500)
            off = page.evaluate(OBSERVE)
            page.screenshot(path=f"{OUT}/buyer-{form}-offline.png")
            kept = [boxes.nth(i).input_value() for i in range(boxes.count())]
            ctx.set_offline(False)
            page.wait_for_timeout(3000)
            note(f"buyer-{form}", {"typed": typed, "kept_after_error": kept, "offline": off,
                                   "back_online": page.evaluate(OBSERVE), "errors": errs})
            ctx.close()

    # ------------------------------------------------------------------ сайт: удаление аккаунта
    if wanted("site-delete"):
        ctx = browser.new_context(**iphone)
        page = ctx.new_page()
        page.goto(S + "/delete/", wait_until="networkidle", timeout=45_000)
        page.fill("#phone", "+7 900 000-00-99")
        ctx.set_offline(True)
        page.locator("#step-phone button[type=submit], #step-phone button").first.click()
        page.wait_for_timeout(1500)
        err = page.locator("#error").inner_text() if page.locator("#error").is_visible() else None
        page.screenshot(path=f"{OUT}/site-delete-offline.png")
        kept = page.input_value("#phone")
        ctx.set_offline(False)
        note("site-delete", {"error_text": err, "phone_kept": kept,
                             "button_disabled_while_sending": None})
        ctx.close()
    browser.close()

with open(f"{OUT}/net.json", "w") as f:
    json.dump(facts, f, ensure_ascii=False, indent=2)
