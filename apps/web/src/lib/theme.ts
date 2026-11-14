// Тема (09 §10, «Строгий»): светлая (по умолчанию, без атрибута) и тёмная
// (data-theme="dark" на <html>, его читает tokens.css). Тот же ключ
// читает public/theme-init.js до первой отрисовки.
import type { ThemeName } from "@rasrochka/tokens";
import { useSyncExternalStore } from "react";

export type ThemePreference = ThemeName;

const KEY = "rasrochka.theme";
const listeners = new Set<() => void>();

export function readThemePreference(): ThemePreference {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function setThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  try {
    if (preference === "light") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, preference);
  } catch {
    // Хранилище запрещено — тема действует до перезагрузки.
  }
  if (preference === "light") delete root.dataset.theme;
  else root.dataset.theme = preference;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, readThemePreference, () => "light");
}
