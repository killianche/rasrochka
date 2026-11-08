// Веб-версия демо (только демо, D-003): токен и настройки — в localStorage адреса.
import type { Persist } from "./memory-store";

const ls = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function securePersist(key: string): Persist {
  return {
    load: async () => ls()?.getItem(key) ?? null,
    save: async (value) => {
      if (value === null) ls()?.removeItem(key);
      else ls()?.setItem(key, value);
    },
  };
}

export function securePrefs(prefix: string) {
  return {
    get: async (key: string) => ls()?.getItem(`${prefix}.${key}`) ?? null,
    set: async (key: string, value: string) => ls()?.setItem(`${prefix}.${key}`, value),
  };
}
