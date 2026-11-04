// Вход покупателя по демо-ссылке: /demo/<кто> → POST /v1/auth/demo-login →
// refresh в localStorage приложения покупателя (тот же ключ, что
// apps/client/src/api/memory-store.ts) → приложение. Отдельный файл — CSP
// демо запрещает встроенные скрипты.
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
    if (!res.ok || body.next !== "client")
      throw new Error(body?.error?.message ?? String(res.status));
    localStorage.setItem("rasrochka.client.refresh", body.refreshToken);
    location.replace("/");
  } catch {
    status.textContent = "Не получилось войти по ссылке. ";
    const a = document.createElement("a");
    a.href = "/login";
    a.textContent = "Войти по номеру";
    status.append(a);
  }
})();
