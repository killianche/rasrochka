// Сессия приложения магазина — общая логика приложений (@rasrochka/app-shell):
// тот же вход по коду, что у покупателя, токены магазина (app: "business"),
// выбранный магазин переживает обновление входа.
//
// Демо (EXPO_PUBLIC_DEMO=1, только сборка демо): «Представить, что нет сети» —
// запросы к API падают так же, как без интернета, и onlineManager считает, что
// сети нет. Владелец проверяет приём без сети со своего телефона, не включая
// авиарежим (веб-версия без сети не откроется вовсе). В рабочей сборке
// переключателя нет — проверка scripts/check-prod-build.mjs.
import { createAppSession } from "@rasrochka/app-shell";
import { onlineManager } from "@tanstack/react-query";

export const app = createAppSession("business");
export const { store, session, startLogin, confirmLogin, useSignedIn, prefs } = app;

export const DEMO = process.env.EXPO_PUBLIC_DEMO === "1";

let fakeOffline = false;
const fakeListeners = new Set<() => void>();

export const demoOffline = {
  get: () => fakeOffline,
  set(value: boolean) {
    if (!DEMO) return;
    fakeOffline = value;
    onlineManager.setOnline(!value);
    for (const l of fakeListeners) l();
  },
  subscribe(listener: () => void) {
    fakeListeners.add(listener);
    return () => {
      fakeListeners.delete(listener);
    };
  },
};

/** fetch для клиента API: в демо при «нет сети» — та же ошибка, что без интернета. */
const demoFetch: typeof fetch = (input, init) =>
  fakeOffline ? Promise.reject(new TypeError("Network request failed")) : fetch(input, init);

export function setupApi(): void {
  app.setupApi(DEMO ? { fetch: demoFetch } : {});
}
