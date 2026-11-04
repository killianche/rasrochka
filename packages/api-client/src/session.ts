// Обновление сессии и выход — одна логика на веб и приложения (D-078,
// разбор 2026-11-04-payments-and-session, угол 1; цикл 5 — общая часть
// вынесена сюда из apps/web). У платформы — только своё хранилище токенов
// (TokenStore): веб — localStorage + sessionStorage вкладки, приложение —
// SecureStore. Правила, которые здесь держатся:
//   * одно обновление за раз: на все запросы (и на все вкладки — замком
//     платформы, в вебе Web Locks); внутри замка — свежий refresh из
//     хранилища, а не тот, что был до ожидания (повтор старого сервер
//     считает кражей и отзывает сессию);
//   * выходим только по отказу сервера (401, 403 auth.account_blocked);
//     нет сети, сервер недоступен, запрос оборван — сессия цела;
//   * «Выйти» — под тем же замком; ответ обновления, пришедший после
//     «Выйти», не впускает обратно: новый токен тоже отзывается.

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/** Хранилище токенов платформы. Чтение — синхронное (приложение грузит SecureStore в память при запуске). */
export interface TokenStore {
  accessToken(): string | null;
  setAccess(token: string | null): void;
  /** Свежий refresh: в вебе другая вкладка могла его только что сменить. */
  refreshToken(): string | null;
  hasSession(): boolean;
  signIn(tokens: SessionTokens): void;
  signOut(): void;
  /** Отметка «работает» (предел бездействия в вебе). */
  touch?(): void;
  /** Веб: в хранилище вошёл другой человек, а вкладка не узнала — её открыть заново. */
  switchedElsewhere?(): boolean;
}

/** Ошибка запроса, по которой решается «выйти или нет». */
export interface SessionFailure extends Error {
  status?: number | null;
  code?: string | null;
}

export interface SessionControllerDeps {
  store: TokenStore;
  /** Обменять refresh на пару токенов (POST /v1/auth/refresh). */
  exchange(refreshToken: string): Promise<SessionTokens>;
  /** Отозвать refresh на сервере; без сети — молча. */
  revoke(refreshToken: string): Promise<void>;
  /** Ошибка запроса → SessionFailure (нет сети, 5xx, 4xx с кодом). */
  failureOf(error: unknown): SessionFailure;
  /** Замок на все вкладки; без него — одно обновление на этот процесс. */
  lock?: <T>(run: () => Promise<T>) => Promise<T>;
  /** Веб: вкладку пора открыть заново (вошёл другой человек). */
  onSwitchedElsewhere?: () => void;
}

/** Отказ сервера во входе: сессия отозвана, истекла, refresh не тот, человек заблокирован. */
export function signsOut(failure: { status?: number | null; code?: string | null }): boolean {
  return (
    failure.status === 401 || (failure.status === 403 && failure.code === "auth.account_blocked")
  );
}

export function createSessionController(deps: SessionControllerDeps) {
  const { store } = deps;
  const lock = deps.lock ?? (<T>(run: () => Promise<T>) => run());
  let refreshing: Promise<string | null> | null = null;
  /** Растёт при каждом «Выйти»: ответ обновления, пришедший после, не впускает обратно. */
  let signOutEpoch = 0;
  /** Почему не удалось обновить сессию, если она цела (нет сети, сервер недоступен). */
  let lastFailure: SessionFailure | null = null;

  /** Обновить access по refresh. null — сессии нет, она отозвана или нет связи (см. lastFailure). */
  function refreshAccess(): Promise<string | null> {
    refreshing ??= lock(async () => {
      if (store.switchedElsewhere?.()) {
        deps.onSwitchedElsewhere?.();
        return null;
      }
      let refreshToken = store.refreshToken();
      if (refreshToken === null) return null;
      const epoch = signOutEpoch;
      for (let attempt = 0; ; attempt += 1) {
        try {
          const tokens = await deps.exchange(refreshToken);
          lastFailure = null;
          // Пока шёл запрос, человек нажал «Выйти» — отзываем и новый токен.
          if (epoch !== signOutEpoch) {
            await deps.revoke(tokens.refreshToken);
            return null;
          }
          store.signIn(tokens);
          return tokens.accessToken;
        } catch (error) {
          const failure = deps.failureOf(error);
          // Пока шёл запрос, другая вкладка сменила токен (нет замка) — один
          // раз пробуем свежий, а не выходим из-за неё.
          const latest = store.refreshToken();
          if (attempt === 0 && latest !== null && latest !== refreshToken) {
            refreshToken = latest;
            continue;
          }
          if (!signsOut(failure)) {
            lastFailure = failure;
            return null;
          }
          store.signOut();
          return null;
        }
      }
    }).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  return {
    refreshAccess,

    /**
     * Access для запроса с Bearer. После перезапуска access в памяти нет —
     * сначала обновляем его по refresh. Сессия цела, но обновить не вышло
     * (нет сети) — бросаем ошибку связи, а не отправляем на вход.
     */
    async accessTokenForRequest(): Promise<string | null> {
      store.touch?.();
      const access = store.accessToken();
      if (access !== null || !store.hasSession()) return access;
      const fresh = await refreshAccess();
      if (fresh === null && store.hasSession()) {
        throw lastFailure ?? deps.failureOf(new TypeError("refresh"));
      }
      return fresh;
    },

    /** Выйти: под замком обновления; отзыв — уже без замка. */
    async signOut(): Promise<void> {
      signOutEpoch += 1;
      const refreshToken = await lock(async () => {
        const token = store.refreshToken();
        store.signOut();
        return token;
      });
      if (refreshToken !== null) await deps.revoke(refreshToken);
    },

    /** Последняя ошибка обновления при целой сессии — для «Нет связи». */
    lastFailure: () => lastFailure,
  };
}

export type SessionController = ReturnType<typeof createSessionController>;
