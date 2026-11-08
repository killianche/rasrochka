// Вход и сессия приложений (покупателя и магазина) — одна логика (цикл 13):
// обновление и выход — общие с кабинетом (@rasrochka/api-client: одно обновление
// за раз, выход только по отказу сервера, «нет сети» — не выход; D-078). Здесь —
// хранилище платформы и вход по коду; чем приложения различаются — `app`
// (verifyOtp выдаёт токены покупателя или магазина) и ключ хранилища.
import {
  configureApiClient,
  createSessionController,
  failureFromThrown,
  logout,
  refreshSession,
  type StartOtpResponse,
  startOtp,
  unwrap,
  verifyOtp,
} from "@rasrochka/api-client";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { createMemoryStore, refreshKey } from "./memory-store";
import { securePersist, securePrefs } from "./secure-store";

export type AppKind = "client" | "business";
export type LoginChallenge = StartOtpResponse;
export type ConfirmResult = { status: "signed_in" } | { status: "waiting"; retryInSec: number };

/** Адрес API: EXPO_PUBLIC_API_URL; веб-версия демо — тот же адрес, что страница. */
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured;
  if (Platform.OS === "web" && typeof location !== "undefined") return location.origin;
  return "http://127.0.0.1:3200";
}

export function createAppSession(app: AppKind) {
  const store = createMemoryStore(securePersist(refreshKey(app)));
  // Выбранный магазин (приложение магазина): refresh просит его у сервера, иначе
  // новый access пришёл бы без магазина — как в кабинете (switch-org, orgId).
  const orgPersist = securePersist(`rasrochka.${app}.org`);
  let org: string | null = null;
  const revoke = async (refreshToken: string) => {
    await unwrap(logout({ body: { refreshToken }, throwOnError: false })).catch(() => undefined);
  };
  const session = createSessionController({
    store,
    exchange: (refreshToken) =>
      unwrap(
        refreshSession({
          body: { refreshToken, ...(org ? { orgId: org } : {}) },
          throwOnError: false,
        }),
      ),
    revoke,
    failureOf: failureFromThrown,
  });
  return {
    app,
    store,
    session,
    /** Прочитать вход и выбранный магазин при запуске. */
    async hydrate(): Promise<void> {
      org = await orgPersist.load().catch(() => null);
      await store.hydrate();
    },
    orgId: () => org,
    setOrg(id: string | null) {
      org = id;
      void orgPersist.save(id).catch(() => undefined);
    },
    prefs: securePrefs(`rasrochka.${app}`),
    /** fetch — подмена для демо «Представить, что нет сети» (приложение магазина). */
    setupApi(options: { fetch?: typeof fetch } = {}) {
      configureApiClient({
        baseUrl: apiBaseUrl(),
        getAccessToken: session.accessTokenForRequest,
        refreshAccessToken: session.refreshAccess,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      });
    },
    startLogin(phone: string): Promise<LoginChallenge> {
      return unwrap(startOtp({ body: { phone }, throwOnError: false }));
    },
    /** Код (или звонок) → токены этого приложения. */
    async confirmLogin(otpId: string, code?: string): Promise<ConfirmResult> {
      const body = await unwrap(
        verifyOtp({ body: { otpId, app, ...(code ? { code } : {}) }, throwOnError: false }),
      );
      if ("status" in body) return { status: "waiting", retryInSec: body.retryInSec };
      store.signIn(body);
      return { status: "signed_in" };
    },
    async signOut(): Promise<void> {
      org = null;
      void orgPersist.save(null).catch(() => undefined);
      await session.signOut();
    },
    /** Есть ли вход (refresh в хранилище) — подписка на хранилище токенов. */
    useSignedIn(): boolean {
      return useSyncExternalStore(store.subscribe, store.hasSession, store.hasSession);
    },
  };
}

export type AppSession = ReturnType<typeof createAppSession>;
