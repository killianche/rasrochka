// Есть ли вход (refresh в хранилище) — подписка на хранилище токенов.
import { useSyncExternalStore } from "react";
import { store } from "./api/session";

export function useSignedIn(): boolean {
  return useSyncExternalStore(store.subscribe, store.hasSession, store.hasSession);
}
