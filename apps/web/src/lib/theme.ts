// Тема (09 §10): по prefers-color-scheme или по переключателю. tokens.css
// читает атрибут data-theme на <html>; без него — системная тема.
// Тот же ключ читает встроенный скрипт в index.html до первой отрисовки.
import { useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";

const KEY = "rasrochka.theme";
const listeners = new Set<() => void>();

export function readThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  try {
    if (preference === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, preference);
  } catch {
    // Хранилище запрещено — тема действует до перезагрузки.
  }
  if (preference === "system") delete root.dataset.theme;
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
  return useSyncExternalStore(subscribe, readThemePreference, () => "system");
}
