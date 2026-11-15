// Тема (09 §10, D-104): две светлые — «Небо» (по умолчанию, без атрибута) и
// «Тетрадь» (data-theme="tetrad" на <html>, его читает tokens.css). Тот же ключ
// читает public/theme-init.js до первой отрисовки.
import type { ThemeName } from "@rasrochka/tokens";
import { useSyncExternalStore } from "react";

export type ThemePreference = ThemeName;

const KEY = "rasrochka.theme";
const listeners = new Set<() => void>();

export function readThemePreference(): ThemePreference {
  try {
    return localStorage.getItem(KEY) === "tetrad" ? "tetrad" : "nebo";
  } catch {
    return "nebo";
  }
}

export function setThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  try {
    if (preference === "nebo") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, preference);
  } catch {
    // Хранилище запрещено — тема действует до перезагрузки.
  }
  if (preference === "nebo") delete root.dataset.theme;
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
  return useSyncExternalStore(subscribe, readThemePreference, () => "nebo");
}
