// Вход и сессия приложения покупателя — общая логика приложений
// (@rasrochka/app-shell, createAppSession): та же, что у приложения магазина;
// обновление и выход — общие с кабинетом (D-078).
import { apiBaseUrl, createAppSession } from "@rasrochka/app-shell";

const app = createAppSession("client");

export const { store, session, startLogin, confirmLogin, signOut } = app;
export const setupApi = () => app.setupApi();
export const useSignedIn = app.useSignedIn;
export type { ConfirmResult, LoginChallenge } from "@rasrochka/app-shell";
export { apiBaseUrl };

/** Сайт (1.21): правила, политика, вопросы и ответы — EXPO_PUBLIC_SITE_URL; нет — ссылок нет. */
export function siteUrl(): string | null {
  const configured = process.env.EXPO_PUBLIC_SITE_URL;
  return configured ? configured.replace(/\/$/, "") : null;
}
