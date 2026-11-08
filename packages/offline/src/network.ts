// Состояние связи экрана (цикл 13, разбор «Нет сети и плохая связь»): одна
// логика для плашки кабинета (веб) и приложений (кит). Платформа передаёт,
// есть ли сеть и что с запросами экрана; здесь решается, что сказать человеку.
//
//   offline — сети нет: «Нет сети — показываем сохранённое, обновлено в 14:05»;
//   server  — сеть есть, сервер не отвечает (5xx, молчит, 429): «Сервер не отвечает»;
//   null    — всё хорошо, плашки нет.
//
// Время «обновлено в» — самых старых данных на экране (честно: на экране
// не может быть свежее), без «кто я» — он не про содержимое.

export type NetworkMode = "offline" | "server" | null;

export interface ScreenQuery {
  /** Когда данные пришли с сервера, мс; 0 — данных нет. */
  dataUpdatedAt: number;
  /** Вид ошибки последнего запроса (ApiFailure.kind) или null. */
  errorKind: string | null;
  /** Служебный запрос («кто я»): не про содержимое экрана. */
  service?: boolean;
}

export interface ScreenNetwork {
  mode: NetworkMode;
  /** Время самых старых данных на экране, мс; null — данных нет. */
  updatedAt: number | null;
}

const SERVER_KINDS = new Set(["unavailable", "rate_limited"]);

export function screenNetwork(online: boolean, queries: readonly ScreenQuery[]): ScreenNetwork {
  const content = queries.filter((q) => !q.service);
  const times = content.map((q) => q.dataUpdatedAt).filter((x) => x > 0);
  const updatedAt = times.length > 0 ? Math.min(...times) : null;
  const offlineError = queries.some((q) => q.errorKind === "offline");
  if (!online || offlineError) return { mode: "offline", updatedAt };
  // Ошибка сервера без данных — экран сам покажет карточку с «Повторить»; плашка — когда данные есть.
  if (
    content.some(
      (q) => q.errorKind !== null && SERVER_KINDS.has(q.errorKind) && q.dataUpdatedAt > 0,
    )
  ) {
    return { mode: "server", updatedAt };
  }
  return { mode: null, updatedAt };
}
