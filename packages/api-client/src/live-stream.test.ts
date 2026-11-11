// Поток событий магазина (кабинет и приложение магазина): кадры, сигналы, переподключение по bye
// сразу, пауза после обрыва, одно обновление токена на 401, на 403 — стоп,
// тишина дольше пульсов — переподключение.
import { describe, expect, it, vi } from "vitest";
import { type LiveSignal, parseFrames, startLiveStream } from "./live-stream";

const ID = "7004ffd4-facb-4c7d-b559-c5fbcd1261db";

const sse = (...frames: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        for (const f of frames) c.enqueue(enc.encode(f));
        c.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
const frame = (event: string, data: unknown = {}) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function harness(
  responses: (() => Response)[],
  opts: { token?: () => Promise<string | null>; refresh?: () => Promise<string | null> } = {},
) {
  const signals: LiveSignal[] = [];
  const live: boolean[] = [];
  const sleeps: number[] = [];
  let call = 0;
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    const next = responses[call++];
    // Ответы кончились — «висим», как открытый поток, пока не остановят.
    if (next === undefined) return new Promise<Response>(() => undefined);
    return next();
  });
  const refresh = vi.fn(opts.refresh ?? (async () => "fresh"));
  const stop = startLiveStream({
    url: "https://api.test/v1/org/events",
    token: opts.token ?? (async () => "token"),
    refresh,
    onSignal: (s) => signals.push(s),
    onLive: (v) => live.push(v),
    retryMs: [10, 20],
    heartbeatSec: 60,
    fetch: fetchMock as unknown as typeof fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
  return { signals, live, sleeps, fetchMock, refresh, stop };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

describe("разбор кадров", () => {
  it("события, комментарии-пульс и хвост без конца кадра", () => {
    const { frames, rest } = parseFrames(
      `${frame("ready", { maxSec: 300 })}: \n\n${frame("contract", { contractId: ID })}event: by`,
    );
    expect(frames).toEqual([
      { event: "ready", data: { maxSec: 300 } },
      { event: "contract", data: { contractId: ID } },
    ]);
    expect(rest).toBe("event: by");
  });

  it("битый JSON пропускается, поток не падает", () => {
    expect(parseFrames("event: contract\ndata: {не json\n\n").frames).toEqual([]);
  });
});

describe("поток", () => {
  it("changed — сигнал; bye — сразу новое подключение и resync", async () => {
    const h = harness([
      () => sse(frame("ready"), frame("changed"), frame("bye")),
      () => sse(frame("ready")),
    ]);
    await settle();
    expect(h.signals).toEqual([{ kind: "changed" }, { kind: "resync" }]);
    expect(h.sleeps[0]).toBe(10); // пауза — только после второго (оборванного без bye) потока
    expect(h.fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { authorization: "Bearer token" },
    });
    expect(h.live.slice(0, 3)).toEqual([true, false, true]);
    h.stop();
  });

  it("gap — resync; незнакомое событие — пропуск", async () => {
    const h = harness([() => sse(frame("ready"), frame("whatever", { x: 1 }), frame("gap"))]);
    await settle();
    expect(h.signals).toEqual([{ kind: "resync" }]);
    h.stop();
  });

  it("обрыв — пауза растёт до последнего шага; после ready снова с первого", async () => {
    const h = harness([
      () => new Response(null, { status: 503 }),
      () => new Response(null, { status: 503 }),
      () => new Response(null, { status: 503 }),
      () => sse(frame("ready")),
      () => new Response(null, { status: 503 }),
    ]);
    await settle();
    expect(h.sleeps).toEqual([10, 20, 20, 10, 20]);
    h.stop();
  });

  it("401 — одно обновление токена; второй 401 подряд — пауза, а не круг обновлений", async () => {
    const h = harness([
      () => new Response(null, { status: 401 }),
      () => new Response(null, { status: 401 }),
    ]);
    await settle();
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(h.sleeps).toEqual([10]);
    h.stop();
  });

  it("нет связи при получении токена — пауза и новая попытка, а не конец потока", async () => {
    let first = true;
    const h = harness([() => sse(frame("ready"))], {
      token: async () => {
        if (first) {
          first = false;
          throw new TypeError("Network request failed");
        }
        return "token";
      },
    });
    await settle();
    // Пауза после «нет связи», затем подключение (дальше поток кончился — обрыв).
    expect(h.sleeps[0]).toBe(10);
    expect(h.fetchMock).toHaveBeenCalled();
    expect(h.live[0]).toBe(true);
    h.stop();
  });

  it("401 и refresh не дошёл (нет связи) — пауза; на следующем 401 обновляем снова", async () => {
    const h = harness(
      [() => new Response(null, { status: 401 }), () => new Response(null, { status: 401 })],
      { refresh: async () => null },
    );
    await settle();
    expect(h.refresh).toHaveBeenCalledTimes(2);
    expect(h.sleeps.slice(0, 2)).toEqual([10, 20]);
    h.stop();
  });

  it("403 — поток не нужен: больше не подключаемся", async () => {
    const h = harness([() => new Response(null, { status: 403 })]);
    await settle();
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.sleeps).toEqual([]);
    h.stop();
  });

  it("тишина дольше 2,5 пульса — попытка обрывается, поток переподключается", async () => {
    let cancelled = false;
    const silent = () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new TextEncoder().encode(frame("ready", { heartbeatSec: 0.01 })));
          },
          cancel() {
            cancelled = true;
          },
        }),
        { status: 200 },
      );
    const h = harness([silent, () => sse(frame("ready"))]);
    await new Promise((r) => setTimeout(r, 150));
    expect(h.fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(h.live.slice(0, 2)).toEqual([true, false]);
    expect(cancelled || h.sleeps.length > 0).toBe(true);
    h.stop();
  });

  it("отказ сервера — тело отказа отменяется, соединение свободно", async () => {
    const cancel = vi.fn();
    const refused = () => new Response(new ReadableStream({ cancel }), { status: 429 });
    const h = harness([refused]);
    await settle();
    expect(cancel).toHaveBeenCalled();
    h.stop();
  });

  it("нет входа (токена нет) — не подключаемся", async () => {
    const fetchMock = vi.fn();
    const stop = startLiveStream({
      url: "u",
      token: async () => null,
      refresh: async () => null,
      onSignal: () => undefined,
      onLive: () => undefined,
      retryMs: [10],
      heartbeatSec: 25,
      fetch: fetchMock as unknown as typeof fetch,
    });
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    stop();
  });
});
