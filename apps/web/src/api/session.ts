// Токены входа в вебе. API отдаёт оба токена в теле ответа (куки не ставит):
//   access (15 мин) — только в памяти вкладки: не переживает перезагрузку и не
//     виден другим вкладкам;
//   refresh (90 дней, ротация) — в sessionStorage: вход переживает перезагрузку
//     вкладки и исчезает, когда вкладку закрыли. Риск: любой скрипт на нашей
//     странице (XSS) может прочитать sessionStorage. Защита — без сторонних
//     скриптов на странице и строгий CSP на проде; повтор украденного refresh
//     после ротации отзывает всю цепочку сессий на сервере.
//   выбранный магазин — там же: refresh просит его у сервера (orgId), иначе
//     новый access пришёл бы без магазина.

const REFRESH_KEY = "rasrochka.refresh";
const ORG_KEY = "rasrochka.org";

export interface SignInTokens {
  accessToken: string;
  refreshToken: string;
}

function storage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    // Хранилище бывает запрещено настройками браузера — тогда вход живёт до перезагрузки.
    return null;
  }
}

export function createSession() {
  let access: string | null = null;
  // Копии в памяти — на случай недоступного sessionStorage.
  let refresh: string | null = storage()?.getItem(REFRESH_KEY) ?? null;
  let org: string | null = storage()?.getItem(ORG_KEY) ?? null;
  const listeners = new Set<() => void>();

  const write = (key: string, value: string | null) => {
    const store = storage();
    if (!store) return;
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  };
  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    accessToken: () => access,
    refreshToken: () => refresh,
    orgId: () => org,
    /** Есть чем восстановить вход (refresh), даже если access ещё не получен. */
    hasSession: () => refresh !== null,

    signIn(tokens: SignInTokens) {
      access = tokens.accessToken;
      refresh = tokens.refreshToken;
      write(REFRESH_KEY, refresh);
      notify();
    },
    /** Новый access (после смены магазина); refresh прежний. null — access истёк. */
    setAccess(token: string | null) {
      access = token;
    },
    setOrg(orgId: string | null) {
      org = orgId;
      write(ORG_KEY, orgId);
    },
    signOut() {
      access = null;
      refresh = null;
      org = null;
      write(REFRESH_KEY, null);
      write(ORG_KEY, null);
      notify();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Session = ReturnType<typeof createSession>;

/** Сессия приложения (одна на вкладку). */
export const session: Session = createSession();
