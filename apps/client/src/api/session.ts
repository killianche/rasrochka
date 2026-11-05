// Вход и сессия приложения покупателя. Обновление и выход — общая логика
// пакета (@rasrochka/api-client: одно обновление за раз, выход только по
// отказу сервера, «нет сети» — не выход; D-078). Здесь — только хранилище
// платформы (persist: SecureStore / localStorage) и вход по коду.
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
import { Platform } from "react-native";
import { createMemoryStore } from "./memory-store";
import { persist } from "./persist";

export const store = createMemoryStore(persist);

async function revoke(refreshToken: string): Promise<void> {
  await unwrap(logout({ body: { refreshToken }, throwOnError: false })).catch(() => undefined);
}

export const session = createSessionController({
  store,
  exchange: (refreshToken) =>
    unwrap(refreshSession({ body: { refreshToken }, throwOnError: false })),
  revoke,
  failureOf: failureFromThrown,
});

/** Адрес API: EXPO_PUBLIC_API_URL; веб-версия демо — тот же адрес, что страница. */
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured;
  if (Platform.OS === "web" && typeof location !== "undefined") return location.origin;
  return "http://127.0.0.1:3200";
}

/** Сайт (1.21): правила, политика, вопросы и ответы — EXPO_PUBLIC_SITE_URL; нет — ссылок нет. */
export function siteUrl(): string | null {
  const configured = process.env.EXPO_PUBLIC_SITE_URL;
  return configured ? configured.replace(/\/$/, "") : null;
}

export function setupApi(): void {
  configureApiClient({
    baseUrl: apiBaseUrl(),
    getAccessToken: session.accessTokenForRequest,
    refreshAccessToken: session.refreshAccess,
  });
}

export type LoginChallenge = StartOtpResponse;

export function startLogin(phone: string): Promise<LoginChallenge> {
  return unwrap(startOtp({ body: { phone }, throwOnError: false }));
}

export type ConfirmResult = { status: "signed_in" } | { status: "waiting"; retryInSec: number };

/** Код (или звонок) → токены приложения покупателя. */
export async function confirmLogin(otpId: string, code?: string): Promise<ConfirmResult> {
  const body = await unwrap(
    verifyOtp({ body: { otpId, app: "client", ...(code ? { code } : {}) }, throwOnError: false }),
  );
  if ("status" in body) return { status: "waiting", retryInSec: body.retryInSec };
  store.signIn(body);
  return { status: "signed_in" };
}

export const signOut = (): Promise<void> => session.signOut();
