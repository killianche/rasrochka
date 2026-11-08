// Токен входа и мелкие настройки на телефоне — SecureStore (Keychain /
// Keystore); веб-версия демо — localStorage (secure-store.web.ts). Ключи —
// у каждого приложения свои: rasrochka.client.*, rasrochka.business.*.
import * as SecureStore from "expo-secure-store";
import type { Persist } from "./memory-store";

export function securePersist(key: string): Persist {
  return {
    load: () => SecureStore.getItemAsync(key),
    save: (value) =>
      value === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, value),
  };
}

export function securePrefs(prefix: string) {
  return {
    get: (key: string) => SecureStore.getItemAsync(`${prefix}.${key}`),
    set: (key: string, value: string) => SecureStore.setItemAsync(`${prefix}.${key}`, value),
  };
}
