// Тема веба (09 §10): «Сейф» (тёмная, D-144, data-theme="seyf"), её светлая пара
// «Сейф · день» (D-147, data-theme="seyfDay"), «Небо» (светлая, без атрибута) и
// «Тетрадь» (data-theme="tetrad"); атрибут на <html> читает tokens.css.
// Выбор человека хранится под ключом KEY и действует везде. Пока он ничего не выбрал,
// тема зависит от адреса: кабинет магазина — «Сейф», админка и открытые страницы
// (фото с телефона, проверка справки) — «Небо». То же правило до первой отрисовки
// повторяет public/theme-init.js (их сверяет theme.test.ts).
import { WEB_SCREENS } from "@rasrochka/rules";
import { WEB_THEMES, type WebThemeName } from "@rasrochka/tokens";
import { useSyncExternalStore } from "react";

export type ThemePreference = WebThemeName;

const KEY = "rasrochka.theme";
const listeners = new Set<() => void>();
/** Выбор, когда хранилище запрещено: действует до перезагрузки. */
let unsaved: ThemePreference | null = null;

/**
 * Адреса, где без выбора человека — «Небо»: админка платформы и страницы без входа.
 * Адреса — из реестра окон, но не через webPath: это не переходы, а правило темы
 * (webPath карта окон считает ссылкой с каждой страницы, которая грузит тему).
 */
const LIGHT_BY_DEFAULT: readonly string[] = [
  WEB_SCREENS["admin-overview"].path,
  WEB_SCREENS.photo.path,
  WEB_SCREENS["payoff-check"].path,
];

/** Тема по умолчанию для адреса: кабинет магазина — «Сейф» (D-144), остальное — «Небо». */
export function defaultTheme(pathname: string): ThemePreference {
  const light = LIGHT_BY_DEFAULT.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return light ? "nebo" : "seyf";
}

function isTheme(value: string | null): value is ThemePreference {
  return value !== null && (WEB_THEMES as readonly string[]).includes(value);
}

/** Сохранённый выбор человека; null — не выбирал (или хранилище запрещено). */
function storedTheme(): ThemePreference | null {
  try {
    const value = localStorage.getItem(KEY);
    return isTheme(value) ? value : null;
  } catch {
    return unsaved;
  }
}

function currentPath(): string {
  return typeof location === "undefined" ? "/" : location.pathname;
}

export function readThemePreference(pathname: string = currentPath()): ThemePreference {
  return storedTheme() ?? defaultTheme(pathname);
}

function apply(theme: ThemePreference): void {
  const root = document.documentElement;
  if (theme === "nebo") delete root.dataset.theme;
  else root.dataset.theme = theme;
  for (const listener of listeners) listener();
}

/** Выбор человека: запоминается (и «Небо» тоже — иначе в кабинете вернулся бы «Сейф»). */
export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(KEY, preference);
  } catch {
    // Хранилище запрещено — тема действует до перезагрузки.
    unsaved = preference;
  }
  apply(preference);
}

/** Переход по адресу: без выбора человека тема следует за разделом (кабинет / админка). */
export function syncThemeWithPath(pathname: string): void {
  const theme = readThemePreference(pathname);
  const root = document.documentElement;
  if ((root.dataset.theme ?? "nebo") !== theme) apply(theme);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    subscribe,
    () => readThemePreference(),
    () => "seyf",
  );
}
