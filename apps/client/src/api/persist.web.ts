// Веб-версия (только демо, D-003): refresh — в localStorage этого адреса.
import { type Persist, REFRESH_KEY } from "./memory-store";

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const persist: Persist = {
  load: async () => storage()?.getItem(REFRESH_KEY) ?? null,
  save: async (value) => {
    if (value === null) storage()?.removeItem(REFRESH_KEY);
    else storage()?.setItem(REFRESH_KEY, value);
  },
};

export const prefs = {
  get: async (key: string) => storage()?.getItem(`rasrochka.client.${key}`) ?? null,
  set: async (key: string, value: string) => storage()?.setItem(`rasrochka.client.${key}`, value),
};
