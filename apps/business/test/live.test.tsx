// Живое «Сегодня» в приложении магазина (D-100): поток стартует, пока
// приложение на экране; сигналы склеиваются в одно обновление «Сегодня»,
// кассы и договоров; в фоне поток закрыт, после возврата — перечитать.
import type { LiveStreamDeps } from "@rasrochka/api-client";
import { LIVE } from "@rasrochka/rules";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "o1";

const started: LiveStreamDeps[] = [];
const stops: ReturnType<typeof vi.fn>[] = [];
vi.mock("@rasrochka/api-client", () => ({
  startLiveStream: (deps: LiveStreamDeps) => {
    started.push(deps);
    const stop = vi.fn();
    stops.push(stop);
    return stop;
  },
}));

let appState = "active";
const appListeners = new Set<(s: string) => void>();
vi.mock("react-native", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AppState: {
    get currentState() {
      return appState;
    },
    addEventListener: (_: string, l: (s: string) => void) => {
      appListeners.add(l);
      return { remove: () => appListeners.delete(l) };
    },
  },
}));

vi.mock("@rasrochka/app-shell", () => ({
  apiBaseUrl: () => "http://api.test",
  deviceStorage: {},
}));

let fakeOffline = false;
const demoListeners = new Set<() => void>();
vi.mock("@/session", () => ({
  app: { session: { accessTokenForRequest: vi.fn(), refreshAccess: vi.fn() } },
  demoOffline: {
    get: () => fakeOffline,
    subscribe: (l: () => void) => {
      demoListeners.add(l);
      return () => demoListeners.delete(l);
    },
  },
}));

const { LiveEvents } = await import("@/live");
const { liveFetch } = await import("@/live-fetch");

/** Поток, который подключили n-м по счёту (с нуля). */
function stream(n = 0): LiveStreamDeps {
  const deps = started[n];
  if (!deps) throw new Error(`поток ${n} не подключён`);
  return deps;
}

function setAppState(next: string) {
  appState = next;
  act(() => {
    for (const l of appListeners) l(next);
  });
}

describe("поток событий в приложении магазина", () => {
  let client: QueryClient;
  let invalidate: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.useFakeTimers();
    started.length = 0;
    stops.length = 0;
    appState = "active";
    fakeOffline = false;
    client = new QueryClient();
    invalidate = vi.spyOn(client, "invalidateQueries");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const mount = () =>
    render(
      <QueryClientProvider client={client}>
        <LiveEvents orgId={ORG} />
      </QueryClientProvider>,
    );

  it("подключается к /v1/org/events своим fetch; сигналы — одно обновление на всё", () => {
    mount();
    // Первый запуск — экраны только что загрузились, перечитывать нечего.
    expect(invalidate).not.toHaveBeenCalled();
    expect(started).toHaveLength(1);
    const deps = stream();
    expect(deps.url).toMatch(/\/v1\/org\/events$/);
    expect(deps.fetch).toBe(liveFetch);

    deps.onSignal({ kind: "changed" });
    deps.onSignal({ kind: "changed" });
    deps.onSignal({ kind: "resync" });
    expect(invalidate).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(LIVE.debounceMs);
    });
    expect(invalidate.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      { queryKey: ["business", ORG, "today"] },
      { queryKey: ["business", ORG, "cash"] },
      { queryKey: ["business", ORG, "reports"] },
      { queryKey: ["business", ORG, "forecast"] },
      // Открытая карточка договора — заново (платёж с другого телефона или из кабинета).
      { queryKey: ["business", ORG, "contract"] },
      // Все страницы договоров не грузим на каждый платёж — только помечаем.
      { queryKey: ["business", ORG, "contracts"], refetchType: "none" },
    ]);
  });

  it("в фоне поток закрыт; вернулись — новый поток и сразу перечитать", () => {
    mount();
    setAppState("background");
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(started).toHaveLength(1);

    setAppState("active");
    expect(started).toHaveLength(2);
    expect(invalidate).toHaveBeenCalledTimes(6);
  });

  it("iOS «inactive» (шторка, звонок) — поток не рвётся", () => {
    mount();
    setAppState("inactive");
    expect(stops[0]).not.toHaveBeenCalled();
    expect(started).toHaveLength(1);
  });

  it("сигнал перед уходом в фон — в фоне не перечитываем", () => {
    mount();
    stream().onSignal({ kind: "changed" });
    setAppState("background");
    act(() => {
      vi.advanceTimersByTime(LIVE.debounceMs);
    });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("демо «нет сети» — поток закрыт; сеть вернули — снова подключён", () => {
    mount();
    fakeOffline = true;
    act(() => {
      for (const l of demoListeners) l();
    });
    expect(stops[0]).toHaveBeenCalledTimes(1);
    fakeOffline = false;
    act(() => {
      for (const l of demoListeners) l();
    });
    expect(started).toHaveLength(2);
  });

  it("другой магазин — старый поток закрыт, новый обновляет свои экраны", () => {
    const view = mount();
    view.rerender(
      <QueryClientProvider client={client}>
        <LiveEvents orgId="o2" />
      </QueryClientProvider>,
    );
    expect(stops[0]).toHaveBeenCalledTimes(1);
    stream(1).onSignal({ kind: "changed" });
    act(() => {
      vi.advanceTimersByTime(LIVE.debounceMs);
    });
    expect(invalidate.mock.calls[0]?.[0]).toEqual({ queryKey: ["business", "o2", "today"] });
  });

  it("уход с экрана — поток закрыт", () => {
    const view = mount();
    view.unmount();
    expect(stops[0]).toHaveBeenCalledTimes(1);
  });

  it("опрос: без потока — раз в минуту, с потоком — редкий", async () => {
    const { useLivePollMs } = await import("@/live");
    const seen: number[] = [];
    function Probe() {
      seen.push(useLivePollMs());
      return null;
    }
    render(
      <QueryClientProvider client={client}>
        <LiveEvents orgId={ORG} />
        <Probe />
      </QueryClientProvider>,
    );
    expect(seen.at(-1)).toBe(LIVE.appFallbackPollMs);
    act(() => stream().onLive(true));
    expect(seen.at(-1)).toBe(LIVE.livePollMs);
    act(() => stream().onLive(false));
    expect(seen.at(-1)).toBe(LIVE.appFallbackPollMs);
  });
});
