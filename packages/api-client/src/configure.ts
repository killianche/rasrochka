// Настройка сгенерированного клиента — единственный рукописный код пакета.
// Это не запросы, а параметры: адрес API, Bearer из колбэка приложения и одна
// попытка обновить токен при 401. Все запросы — только через SDK.
import { client } from "./generated/client.gen";

export interface ApiClientSetup {
  /** Адрес API без /v1, например https://api.example.ru */
  baseUrl: string;
  /** Текущий access-токен (SecureStore и т. п.); null — не вошли. */
  getAccessToken: () => string | null | Promise<string | null>;
  /**
   * Обновить пару токенов (refreshSession) и вернуть новый access; null —
   * обновить нельзя, приложение отправляет на вход. Вызывается не больше одного
   * раза на волну 401: повтор старого refresh сервер считает кражей и отзывает сессию.
   */
  refreshAccessToken: () => Promise<string | null>;
  /** Для тестов и особых сред; по умолчанию — глобальный fetch. */
  fetch?: typeof fetch;
}

/** Запросы входа на 401 не повторяем: там 401 значит «войдите заново». */
const isAuthRequest = (url: string) => new URL(url).pathname.startsWith("/v1/auth/");

export function configureApiClient(setup: ApiClientSetup): void {
  const baseFetch = setup.fetch ?? globalThis.fetch;
  let refreshing: Promise<string | null> | null = null;

  /** Одно обновление на всех, кто получил 401 одновременно. */
  const refreshOnce = () => {
    refreshing ??= setup.refreshAccessToken().finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  const fetchWithRefresh = async (input: Request): Promise<Response> => {
    // Тело запроса читается при отправке — для повтора нужна копия заранее.
    const retry = input.clone();
    const response = await baseFetch(input);
    if (response.status !== 401 || isAuthRequest(input.url)) return response;
    const token = await refreshOnce();
    if (token === null) return response;
    retry.headers.set("authorization", `Bearer ${token}`);
    return baseFetch(retry);
  };

  client.setConfig({
    baseUrl: setup.baseUrl,
    auth: async () => (await setup.getAccessToken()) ?? undefined,
    fetch: fetchWithRefresh as typeof fetch,
  });
}
