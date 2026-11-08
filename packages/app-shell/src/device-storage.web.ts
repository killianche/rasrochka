// Веб-версия демо (D-003): то же хранилище в localStorage этого адреса.
import type { DeviceStorage } from "./device-storage";

export type { DeviceStorage } from "./device-storage";

const ls = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const deviceStorage: DeviceStorage = {
  get: async (key) => ls()?.getItem(key) ?? null,
  set: async (key, value) => ls()?.setItem(key, value),
  remove: async (key) => ls()?.removeItem(key),
};
