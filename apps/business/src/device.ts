// Телефон у прилавка (цикл 13): номер телефона для журнала (D-092 «другое
// устройство»), сверка часов с сервером, кэш и очередь отправки — на человека и
// магазин. Всё — в хранилище приложения (@rasrochka/app-shell deviceStorage).
import { apiBaseUrl, deviceStorage } from "@rasrochka/app-shell";
import { clearDeviceCache, uuid } from "@rasrochka/offline";
import { demoOffline } from "./session";

const DEVICE_KEY = "rasrochka.business.device";
let deviceId: string | null = null;

/** Номер этого телефона: создаётся при первом запуске и не меняется. */
export async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  deviceId = (await deviceStorage.get(DEVICE_KEY)) ?? null;
  if (!deviceId) {
    deviceId = uuid();
    await deviceStorage.set(DEVICE_KEY, deviceId);
  }
  return deviceId;
}

let skewMs = 0;
let skewListeners = new Set<() => void>();

/**
 * Сверка часов: время сервера (заголовок Date ответа /v1/health) плюс половина
 * пути против часов телефона. Время приёма без сети — часы телефона с этой
 * поправкой. Без сети — остаётся последняя поправка.
 */
export async function syncClock(): Promise<number> {
  if (demoOffline.get()) return skewMs;
  try {
    const sent = Date.now();
    const res = await fetch(`${apiBaseUrl()}/v1/health`, { cache: "no-store" });
    const got = Date.now();
    const server = Date.parse(res.headers.get("date") ?? "");
    if (!Number.isNaN(server)) {
      skewMs = server + (got - sent) / 2 - got;
      for (const l of skewListeners) l();
    }
  } catch {
    // нет сети — поправка прежняя
  }
  return skewMs;
}

export const clock = {
  skewMs: () => skewMs,
  subscribe(listener: () => void) {
    skewListeners.add(listener);
    return () => {
      skewListeners = new Set([...skewListeners].filter((l) => l !== listener));
    };
  },
};

/** Выход и смена магазина: стереть кэш (очередь — только пустую, это проверяет экран). */
export const clearCache = () => clearDeviceCache(deviceStorage);
