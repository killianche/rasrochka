// Вход сотрудника по демо-ссылке в приложение магазина (цикл 13):
// /demo/<кто> → POST /v1/auth/demo-login → refresh и магазин в localStorage
// приложения магазина (те же ключи, что packages/app-shell: rasrochka.business.refresh,
// rasrochka.business.org) → приложение. Отдельный файл — CSP демо запрещает
// встроенные скрипты. Сотрудники: owner-electronics, seller, cashier, owner-big.
(async () => {
  const who = decodeURIComponent(location.pathname.replace(/^\/demo\/?/, "").replace(/\/$/, ""));
  const status = document.getElementById("status");
  try {
    const res = await fetch("/v1/auth/demo-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ who }),
    });
    const body = await res.json();
    if (!res.ok || body.next === "client")
      throw new Error(body?.error?.message ?? String(res.status));
    // Прошлый вход на этом телефоне — стереть вместе с его кэшем и очередью нельзя
    // молча: очередь проверит приложение (выход только с пустой очередью). Здесь —
    // только токен и магазин нового входа.
    localStorage.setItem("rasrochka.business.refresh", body.refreshToken);
    if (body.orgId) localStorage.setItem("rasrochka.business.org", body.orgId);
    else localStorage.removeItem("rasrochka.business.org");
    localStorage.removeItem("rasrochka.business.me");
    location.replace("/");
  } catch {
    status.textContent = "Не получилось войти по ссылке. ";
    const a = document.createElement("a");
    a.href = "/login";
    a.textContent = "Войти по номеру";
    status.append(a);
  }
})();
