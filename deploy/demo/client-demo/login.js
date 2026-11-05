// Вход покупателя по демо-ссылке: /demo/<кто> → POST /v1/auth/demo-login →
// refresh в localStorage приложения покупателя (тот же ключ, что
// apps/client/src/api/memory-store.ts) → приложение. Отдельный файл — CSP
// демо запрещает встроенные скрипты.
(async () => {
  const who = decodeURIComponent(location.pathname.replace(/^\/demo\/?/, "").replace(/\/$/, ""));
  const status = document.getElementById("status");
  const to = new URLSearchParams(location.search).get("to");
  try {
    const res = await fetch("/v1/auth/demo-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // ?to=… — страница после входа (цикл 10); проверяет и дополняет сервер.
      body: JSON.stringify({ who, ...(to ? { to } : {}) }),
    });
    const body = await res.json();
    if (!res.ok || body.next !== "client")
      throw new Error(body?.error?.message ?? String(res.status));
    localStorage.setItem("rasrochka.client.refresh", body.refreshToken);
    // Сервер вернул только внутренний путь (apps/api/src/demo/link.ts) или null.
    // И здесь — только свой сайт: другой origin после разбора — на главную.
    let dest = "/";
    if (typeof body.to === "string") {
      const url = new URL(body.to, location.origin);
      if (url.origin === location.origin) dest = url.pathname + url.search + url.hash;
    }
    location.replace(dest);
  } catch {
    status.textContent = "Не получилось войти по ссылке. ";
    const a = document.createElement("a");
    a.href = "/login";
    a.textContent = "Войти по номеру";
    status.append(a);
  }
})();
