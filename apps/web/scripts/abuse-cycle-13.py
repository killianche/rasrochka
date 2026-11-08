# Угол Б цикла 13 «Сотрудник ошибся или схитрил»: сценарии внутри одного
# магазина через API демо — тем же путём, что кнопки кабинета, и в обход кнопок.
# Входы — демо-ссылки (/v1/auth/demo-login). Меняет демо-данные «Электроники»
# (платежи, сторно, отключение кассира с возвратом) — после прохода reset.sh.
#   /root/projects/rasrochka/.venv-e2e/bin/python -I apps/web/scripts/abuse-cycle-13.py <файл.json>
import json
import subprocess
import sys
import urllib.error
import urllib.request
import uuid

K = "https://rasrochka-kabinet.217-177-75-68.sslip.io"
OUT = sys.argv[1] if len(sys.argv) > 1 else "docs/shots/2026-11-08-before/abuse.json"
EL = "Электроника Назрань"


def sql(q):
    out = subprocess.run(
        ["docker", "exec", "-i", "rasrochka-demo-pg", "psql", "-qAt", "-U", "postgres", "-d", "rasrochka", "-c", q],
        capture_output=True, text=True, check=True).stdout.strip().splitlines()
    return out


def one(q):
    rows = sql(q)
    return rows[0] if rows else None


def call(method, path, token=None, body=None, key=None):
    headers = {"content-type": "application/json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    if key:
        headers["idempotency-key"] = key
    req = urllib.request.Request(K + "/v1" + path, method=method, headers=headers,
                                 data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:  # noqa: BLE001
            return e.code, {}


def login(who):
    status, body = call("POST", "/auth/demo-login", body={"who": who})
    assert status == 200, (who, status, body)
    token = body["accessToken"]
    if body.get("orgId") is None:
        org = one(f"select id from orgs where name = '{EL}'")
        status, sw = call("POST", "/auth/switch-org", token, {"orgId": org})
        token = sw.get("accessToken", token)
    return token


def cid(number):
    return one(f"select c.id from contracts c join orgs o on o.id=c.org_id where o.name='{EL}' and c.number='{number}'")


def contract(number):
    row = one(f"select remaining_total, next_due_amount from contracts c join orgs o on o.id=c.org_id where o.name='{EL}' and c.number='{number}'")
    rem, nxt = row.split("|")
    return int(rem), int(nxt or 0)


def short(resp):
    status, body = resp
    err = body.get("error") if isinstance(body, dict) else None
    return {"status": status, **({"code": err.get("code"), "message": err.get("message")} if err else {})}


def audit_since(mark, org):
    return sql(f"select action || ' · ' || coalesce(entity,'') || ' · ' || left(coalesce(meta::text,''),140) "
               f"from audit_log where actor_org_id='{org}' and created_at > '{mark}' order by created_at")


org = one(f"select id from orgs where name='{EL}'")
facts = {}
owner, seller, cashier, viewer = (login(w) for w in ("owner-electronics", "seller", "cashier", "viewer"))
mark = one("select now()")

# 1. Кассир принял наличные и сразу сделал сторно.
c4 = cid("А-000004")
r = call("POST", f"/org/contracts/{c4}/payments", cashier, {"amountKop": 100_000, "method": "cash"}, str(uuid.uuid4()))
pid = r[1].get("paymentId") or r[1].get("payment", {}).get("id")
rev = call("POST", f"/org/payments/{pid}/reverse", cashier, {"reason": "other", "text": "передумал"},
           str(uuid.uuid4())) if pid else (0, {})
facts["1_accept_then_reverse"] = {"accept": short(r), "payment": pid, "reverse": short(rev)}

# 2. Принял на чужой договор (тот же магазин) — сервер не знает, что «чужой».
c7 = cid("А-000007")
r = call("POST", f"/org/contracts/{c7}/payments", cashier, {"amountKop": 50_000, "method": "cash"}, str(uuid.uuid4()))
facts["2_wrong_contract"] = {"accept": short(r)}

# 3. Ошибся суммой на порядок: 10 × очередной платёж (в пределах остатка).
rem, nxt = contract("А-000010")
c10 = cid("А-000010")
big = min(nxt * 10, rem)
r = call("POST", f"/org/contracts/{c10}/payments", cashier, {"amountKop": big, "method": "cash"}, str(uuid.uuid4()))
facts["3_amount_x10"] = {"next_due": nxt, "remaining": rem, "sent": big, "accept": short(r)}

# 4. Два сотрудника приняли один и тот же взнос (две вкладки — два ключа).
rem, nxt = contract("А-000009")
c9 = cid("А-000009")
a = call("POST", f"/org/contracts/{c9}/payments", cashier, {"amountKop": nxt, "method": "cash"}, str(uuid.uuid4()))
b = call("POST", f"/org/contracts/{c9}/payments", owner, {"amountKop": nxt, "method": "cash"}, str(uuid.uuid4()))
facts["4_two_staff_same_due"] = {"first": short(a), "second": short(b),
                                 "payments_today": one(f"select count(*) from payments where contract_id='{c9}' and paid_on=current_date")}

# 5. Продавец: простить часть долга, возврат с уменьшением цены, скидка — в обход кнопок.
c12 = cid("А-000012")
rem12, _ = contract("А-000012")
facts["5_seller_forgive"] = short(call("POST", f"/org/contracts/{c12}/forgive", seller,
                                       {"amountKop": 10_000, "reason": "по дружбе", "expectedRemainingKop": rem12},
                                       str(uuid.uuid4())))
facts["5_seller_return_partial"] = short(call("POST", f"/org/contracts/{c12}/return", seller,
                                              {"kind": "partial", "amountKop": 10_000, "reason": "скидка",
                                               "expectedRemainingKop": rem12}, str(uuid.uuid4())))

# 6. Продавец оформляет договор клиенту с «Не оформлять» — смотрим, есть ли такой клиент.
stop = one(f"select person_id from org_client_stops where org_id='{org}' limit 1")
facts["6_stop_client"] = {"person": stop}
if stop:
    tariff = one(f"select id from tariffs where org_id='{org}' order by created_at limit 1")
    draft = {"personId": stop, "tariffId": tariff, "termMonths": 6, "downKop": 200_000,
             "firstDueDate": one("select to_char(date_trunc('month', current_date) + interval '1 month 9 days', 'YYYY-MM-DD')"),
             "items": [{"name": "Проверка", "qty": 1, "unitPriceKop": 1_000_000}]}
    facts["6_seller_creates_for_stop"] = short(call("POST", "/org/contracts", seller, draft))
    facts["6_seller_override_reason"] = short(call("POST", "/org/contracts", seller, {**draft, "overrideReason": "знаю его"}))

# 7. Наблюдатель — действия напрямую через API.
facts["7_viewer"] = {
    "accept": short(call("POST", f"/org/contracts/{c4}/payments", viewer, {"amountKop": 100, "method": "cash"},
                         str(uuid.uuid4()))),
    "reverse": short(call("POST", f"/org/payments/{pid}/reverse", viewer, {"reason": "other", "text": "x"},
                          str(uuid.uuid4()))) if pid else None,
    "forgive": short(call("POST", f"/org/contracts/{c12}/forgive", viewer,
                          {"amountKop": 100, "reason": "x", "expectedRemainingKop": rem12}, str(uuid.uuid4()))),
    "create_contract": short(call("POST", "/org/contracts", viewer, {})),
    "cash": short(call("GET", "/org/cash", viewer)),
}

# 8. Уволенный сотрудник с открытой вкладкой: владелец отключает кассира, кассир жмёт «Принять».
uid = one("select id from users where phone='+79000000003'")
off = call("POST", f"/org/staff/{uid}/disable", owner, {})
after = call("POST", f"/org/contracts/{c4}/payments", cashier, {"amountKop": 100, "method": "cash"}, str(uuid.uuid4()))
read = call("GET", "/org/today", cashier)
facts["8_disabled_staff"] = {"disable": short(off), "accept_with_old_token": short(after), "read": short(read)}
# вернуть кассира — как владелец сделал бы это заново
sql(f"update org_members set status='active' where user_id='{uid}' and org_id='{org}'")

facts["audit"] = audit_since(mark, org)
facts["cash_owner"] = call("GET", "/org/cash", owner)[1]
with open(OUT, "w") as f:
    json.dump(facts, f, ensure_ascii=False, indent=2)
for k, v in facts.items():
    if k != "cash_owner":
        print("•", k, json.dumps(v, ensure_ascii=False)[:700])
