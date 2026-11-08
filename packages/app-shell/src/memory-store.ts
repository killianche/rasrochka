// Токены приложений (покупателя и магазина): access — только в памяти, refresh —
// в хранилище платформы (SecureStore на телефоне, localStorage в веб-версии
// демо; ключ у каждого приложения свой — rasrochka.<app>.refresh). Чтение — из памяти (TokenStore синхронный), запись в хранилище — в
// фоне. При запуске refresh читается один раз (hydrate). Логика обновления и
// выхода — общая с кабинетом (@rasrochka/api-client, createSessionController).
import type { SessionTokens, TokenStore } from "@rasrochka/api-client";

export interface Persist {
  load(): Promise<string | null>;
  save(value: string | null): Promise<void>;
}

/**
 * Ключ refresh приложения; его же пишет страница демо-входа
 * (deploy/demo/client-demo, deploy/demo/business-demo).
 */
export const refreshKey = (app: "client" | "business") => `rasrochka.${app}.refresh`;

export function createMemoryStore(persist: Persist) {
  let access: string | null = null;
  let refresh: string | null = null;
  let hydrated = false;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const l of listeners) l();
  };
  const save = (value: string | null) => {
    void persist.save(value).catch(() => undefined);
  };
  const store: TokenStore & {
    hydrate(): Promise<void>;
    isHydrated(): boolean;
    subscribe(listener: () => void): () => void;
  } = {
    async hydrate() {
      if (hydrated) return;
      refresh = await persist.load().catch(() => null);
      hydrated = true;
      notify();
    },
    isHydrated: () => hydrated,
    accessToken: () => access,
    setAccess(token) {
      access = token;
    },
    refreshToken: () => refresh,
    hasSession: () => refresh !== null,
    signIn(tokens: SessionTokens) {
      access = tokens.accessToken;
      refresh = tokens.refreshToken;
      save(refresh);
      notify();
    },
    signOut() {
      access = null;
      refresh = null;
      save(null);
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return store;
}

export type MemoryStore = ReturnType<typeof createMemoryStore>;
