// Токены входа в вебе. API отдаёт оба токена в теле ответа (куки не ставит):
//   access (15 мин) — только в памяти вкладки: не переживает перезагрузку;
//   refresh (90 дней, ротация) — в localStorage: один на все вкладки кабинета
//     (D-078). Раньше был sessionStorage — у каждой вкладки своя копия: вкладка,
//     открытая из кабинета, получала копию, меняла её на сервере, а первая
//     оставалась со старой — следующий вход сервер считал кражей и выкидывал
//     продавца (разбор 2026-11-04-payments-and-session, угол 1). Обновляет
//     сессию одна вкладка за раз (замок в adapter.ts), остальные узнают о
//     новом токене и о выходе из события storage.
//     Риск: любой скрипт на нашей странице (XSS) может прочитать хранилище —
//     так было и с sessionStorage. Защита — без сторонних скриптов на странице
//     и строгий CSP; повтор украденного refresh после ротации отзывает сессию.
//     Вход теперь переживает закрытие вкладки — выйти можно кнопкой «Выйти».
//     Компьютер у прилавка общий: без работы дольше SESSION.webIdleHours вход
//     забывается (и отзывается на сервере) — отметка последней работы рядом.
//   выбранный магазин — в sessionStorage, у каждой вкладки свой: в одной
//     вкладке «Электроника», в другой «Мебель». refresh просит его у сервера
//     (orgId), иначе новый access пришёл бы без магазина.

import { SESSION } from "@rasrochka/rules";

const REFRESH_KEY = "rasrochka.refresh";
const ORG_KEY = "rasrochka.org";
/** Когда кабинет последний раз ходил в API (мс), — для предела бездействия. */
const ACTIVE_KEY = "rasrochka.activeAt";
const TOUCH_EVERY_MS = 60_000;

export interface SignInTokens {
  accessToken: string;
  refreshToken: string;
}

function store(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return globalThis[kind] ?? null;
  } catch {
    // Хранилище бывает запрещено настройками браузера — тогда вход живёт до перезагрузки.
    return null;
  }
}
const shared = () => store("localStorage");
const tab = () => store("sessionStorage");

/** id сессии — часть refresh до точки: по нему видно, тот же ли это вход. */
const sessionIdOf = (token: string | null) => token?.split(".")[0] ?? null;

export function createSession(now: () => number = Date.now) {
  /** Токены, которые больше никто не использует: их нужно отозвать на сервере. */
  const orphans: string[] = [];
  // Вход прошлой версии кабинета (refresh в sessionStorage) — переносим, а не теряем.
  const legacy = tab()?.getItem(REFRESH_KEY) ?? null;
  if (legacy !== null) {
    const existing = shared()?.getItem(REFRESH_KEY) ?? null;
    if (existing === null) shared()?.setItem(REFRESH_KEY, legacy);
    else if (existing !== legacy) orphans.push(legacy);
    tab()?.removeItem(REFRESH_KEY);
  }
  // Без работы дольше предела — вход забываем: за общим компьютером уже другой.
  const idleMs = SESSION.webIdleHours * 3_600_000;
  const activeAt = Number(shared()?.getItem(ACTIVE_KEY) ?? "0");
  const stale = shared()?.getItem(REFRESH_KEY) ?? null;
  if (stale !== null && idleMs > 0 && activeAt > 0 && now() - activeAt > idleMs) {
    orphans.push(stale);
    shared()?.removeItem(REFRESH_KEY);
    shared()?.removeItem(ACTIVE_KEY);
  }
  let access: string | null = null;
  // Копия в памяти — на случай недоступного хранилища.
  let refresh: string | null = shared()?.getItem(REFRESH_KEY) ?? (stale === null ? legacy : null);
  let org: string | null = tab()?.getItem(ORG_KEY) ?? null;
  /** Вход этой вкладки: другой id в хранилище — там вошёл другой человек. */
  let tabSession = sessionIdOf(refresh);
  let touchedAt = 0;
  const listeners = new Set<() => void>();

  const write = (target: Storage | null, key: string, value: string | null) => {
    if (!target) return;
    if (value === null) target.removeItem(key);
    else target.setItem(key, value);
  };
  const notify = () => {
    for (const listener of listeners) listener();
  };

  /** Свежий refresh: другая вкладка могла его только что сменить. */
  const currentRefresh = () => {
    const stored = shared();
    if (stored) refresh = stored.getItem(REFRESH_KEY);
    return refresh;
  };

  /** Кабинет работает: отметка для предела бездействия (не чаще раза в минуту). */
  const touch = () => {
    const at = now();
    if (at - touchedAt < TOUCH_EVERY_MS) return;
    touchedAt = at;
    write(shared(), ACTIVE_KEY, String(at));
  };

  const forget = () => {
    access = null;
    refresh = null;
    org = null;
    write(tab(), ORG_KEY, null);
  };

  return {
    accessToken: () => access,
    refreshToken: currentRefresh,
    orgId: () => org,
    /** Есть чем восстановить вход (refresh), даже если access ещё не получен. */
    hasSession: () => currentRefresh() !== null,

    signIn(tokens: SignInTokens) {
      access = tokens.accessToken;
      refresh = tokens.refreshToken;
      tabSession = sessionIdOf(refresh);
      write(shared(), REFRESH_KEY, refresh);
      touch();
      notify();
    },
    touch,
    /**
     * В хранилище — вход другого человека, а вкладка об этом не узнала (была
     * заморожена): обменивать его токен нельзя, вкладку нужно открыть заново.
     */
    switchedElsewhere(): boolean {
      const stored = currentRefresh();
      return stored !== null && tabSession !== null && sessionIdOf(stored) !== tabSession;
    },
    /** Отдать токены, которые нужно отозвать на сервере (один раз). */
    takeOrphans(): string[] {
      return orphans.splice(0);
    },
    /** Новый access (после смены магазина); refresh прежний. null — access истёк. */
    setAccess(token: string | null) {
      access = token;
    },
    setOrg(orgId: string | null) {
      org = orgId;
      write(tab(), ORG_KEY, orgId);
    },
    signOut() {
      forget();
      tabSession = null;
      write(shared(), REFRESH_KEY, null);
      write(shared(), ACTIVE_KEY, null);
      notify();
    },
    /**
     * Другая вкладка сменила refresh (событие storage):
     *   same      — тот же вход, просто новый токен; access этой вкладки действует;
     *   signedOut — там вышли: выходим и здесь;
     *   switched  — там вошли за другого: данные этой вкладки — от прежнего
     *               входа, её нужно открыть заново.
     */
    syncFromOtherTab(next: string | null): "same" | "signedOut" | "switched" {
      const before = refresh;
      refresh = next;
      if (next !== null && sessionIdOf(next) === sessionIdOf(before)) return "same";
      tabSession = sessionIdOf(next);
      access = null;
      if (next !== null) return "switched";
      forget();
      notify();
      return "signedOut";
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

/** Сессия приложения (одна на вкладку, refresh — общий на все вкладки). */
export const session: Session = createSession();

// Событие storage приходит только в другие вкладки — не в ту, что писала.
globalThis.addEventListener?.("storage", (event: StorageEvent) => {
  // Только общее хранилище: sessionStorage другой рамки нас не касается.
  if (event.storageArea !== shared()) return;
  if (event.key !== REFRESH_KEY && event.key !== null) return;
  const outcome = session.syncFromOtherTab(event.key === null ? null : event.newValue);
  if (outcome === "switched") globalThis.location?.reload();
});
