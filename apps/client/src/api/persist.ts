// Телефон: refresh — в SecureStore (Keychain / Keystore), не в обычном хранилище.
import * as SecureStore from "expo-secure-store";
import { type Persist, REFRESH_KEY } from "./memory-store";

export const persist: Persist = {
  load: () => SecureStore.getItemAsync(REFRESH_KEY),
  save: (value) =>
    value === null
      ? SecureStore.deleteItemAsync(REFRESH_KEY)
      : SecureStore.setItemAsync(REFRESH_KEY, value),
};

/** Настройки приложения (тема) — там же. */
export const prefs = {
  get: (key: string) => SecureStore.getItemAsync(`rasrochka.client.${key}`),
  set: (key: string, value: string) => SecureStore.setItemAsync(`rasrochka.client.${key}`, value),
};
