// Новая выкладка (11.11.2026, «не работает Сотрудники»): вкладка, открытая до
// выкладки, просит кусок сборки со старым именем — его на сервере уже нет, и
// «Повторить» падает снова. Куска нет при живой сети — перезагружаем страницу
// один раз: она получит новый index.html и новые имена. Метка в sessionStorage
// не даёт зациклиться, если кусок не грузится по другой причине.

const KEY = "rasrochka:stale-build-reload";
/** Повторная перезагрузка — не раньше чем через минуту после прошлой. */
const PAUSE_MS = 60_000;

export function reloadIfStaleBuild(): boolean {
  if (typeof window === "undefined" || !navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < PAUSE_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Vite сообщает о не загруженных зависимостях куска своим событием. */
export function watchStaleBuild(): void {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadIfStaleBuild()) event.preventDefault();
  });
}
