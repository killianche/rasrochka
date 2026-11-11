// Поток событий магазина (GET /v1/org/events, docs/12 «Реальное время»):
// подключение, разбор кадров, переподключение. Без React — его держит
// <LiveEvents> в оболочке кабинета и в приложении магазина (там fetch — из
// expo/fetch, он читает тело по кускам).
//
// EventSource не умеет заголовок Authorization, поэтому — fetch и чтение тела
// по кускам. Сервер сам закрывает поток раз в LIVE.streamMaxSec (bye): тогда
// подключаемся сразу со свежим токеном. Обрыв — пауза по LIVE.retryMs. 401 —
// одно обновление токена; 403 (нет права, магазин закрыт) или нет входа —
// поток не нужен. Нет связи (токен не обновить, refresh не дошёл) — не конец,
// а тот же обрыв: телефон часто открывают без сети, сеть вернётся.
// Сервер шлёт пульс раз в heartbeatSec: тишина дольше 2,5 пульса — связь
// умерла молча (уснувший ноутбук, полуоткрытый TCP), переподключаемся.

export type LiveSignal =
  /** В магазине изменилось: платёж, сторно, подтверждение, операция. */
  | { kind: "changed" }
  /** Сигналы могли потеряться (переподключение, обрыв у сервера) — перечитать всё. */
  | { kind: "resync" };

export interface LiveStreamDeps {
  url: string;
  token: () => Promise<string | null>;
  refresh: () => Promise<string | null>;
  onSignal: (signal: LiveSignal) => void;
  /** Поток подключён (true) или нет (false): от этого зависит шаг опроса. */
  onLive: (live: boolean) => void;
  retryMs: readonly number[];
  fetch?: typeof fetch;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Пульс сервера по умолчанию (до кадра ready), секунд. */
  heartbeatSec: number;
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/** Кадры SSE из текста: «event: x\ndata: {...}\n\n»; комментарии («: ») пропускаем. */
export function parseFrames(buffer: string): {
  frames: { event: string; data: unknown }[];
  rest: string;
} {
  const frames: { event: string; data: unknown }[] = [];
  const text = buffer.replace(/\r\n/g, "\n");
  let start = 0;
  let cut = text.indexOf("\n\n", start);
  while (cut >= 0) {
    const block = text.slice(start, cut);
    start = cut + 2;
    cut = text.indexOf("\n\n", start);
    let event = "message";
    let data = "";
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    if (data === "") continue;
    try {
      frames.push({ event, data: JSON.parse(data) });
    } catch {
      // битый кадр — пропускаем, поток не рвём
    }
  }
  return { frames, rest: text.slice(start) };
}

type Outcome = "bye" | "broken" | "unauthorized" | "forbidden";

/** Запускает поток; возвращает остановку. */
export function startLiveStream(deps: LiveStreamDeps): () => void {
  const ctrl = new AbortController();
  const doFetch = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  let connectedBefore = false;
  let live = false;
  /** Обрывов подряд — для паузы перед следующим подключением. */
  let attempt = 0;
  const setLive = (value: boolean) => {
    if (live === value) return;
    live = value;
    deps.onLive(value);
  };

  async function once(token: string): Promise<Outcome> {
    // Своя отмена у попытки: сторож тишины обрывает её, не останавливая поток.
    const attemptCtrl = new AbortController();
    const abortAttempt = () => attemptCtrl.abort();
    ctrl.signal.addEventListener("abort", abortAttempt, { once: true });
    let heartbeatSec = deps.heartbeatSec;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(abortAttempt, heartbeatSec * 2.5 * 1000);
    };
    try {
      arm();
      const res = await doFetch(deps.url, {
        headers: { authorization: `Bearer ${token}`, accept: "text/event-stream" },
        cache: "no-store",
        signal: attemptCtrl.signal,
      });
      if (!res.ok || res.body === null) {
        // Тело отказа не нужно — освобождаем соединение.
        await res.body?.cancel().catch(() => undefined);
        if (res.status === 401) return "unauthorized";
        if (res.status === 403) return "forbidden";
        return "broken";
      }
      return await read(res.body, attemptCtrl.signal, arm, (sec) => {
        heartbeatSec = sec;
      });
    } finally {
      clearTimeout(watchdog);
      ctrl.signal.removeEventListener("abort", abortAttempt);
    }
  }

  async function read(
    body: ReadableStream<Uint8Array>,
    signal: AbortSignal,
    arm: () => void,
    setHeartbeat: (sec: number) => void,
  ): Promise<Outcome> {
    const reader = body.getReader();
    // Отмена попытки (сторож, остановка) — и чтения тоже: не каждый поток
    // сам знает про сигнал fetch.
    const stopReading = () => void reader.cancel().catch(() => undefined);
    if (signal.aborted) stopReading();
    signal.addEventListener("abort", stopReading, { once: true });
    const decoder = new TextDecoder();
    let buffer = "";
    let outcome: Outcome = "broken";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      arm();
      buffer += decoder.decode(value, { stream: true });
      const parsed = parseFrames(buffer);
      buffer = parsed.rest;
      for (const frame of parsed.frames) {
        if (frame.event === "ready") {
          const sec = (frame.data as { heartbeatSec?: unknown }).heartbeatSec;
          if (typeof sec === "number" && sec > 0) {
            setHeartbeat(sec);
            arm();
          }
          setLive(true);
          attempt = 0;
          // Пока нас не было, сигналы терялись — перечитать (кроме первого раза:
          // экран только что загрузил свежие данные).
          if (connectedBefore) deps.onSignal({ kind: "resync" });
          connectedBefore = true;
          outcome = "broken";
        } else if (frame.event === "changed") {
          deps.onSignal({ kind: "changed" });
        } else if (frame.event === "gap") {
          deps.onSignal({ kind: "resync" });
        } else if (frame.event === "bye") {
          outcome = "bye";
        }
      }
    }
    return outcome;
  }

  async function run() {
    let refreshed = false;
    while (!ctrl.signal.aborted) {
      let outcome: Outcome;
      try {
        // null — входа нет (вышли, сессия отозвана); бросок — нет связи.
        const token = await deps.token();
        if (ctrl.signal.aborted) return;
        if (token === null) {
          setLive(false);
          return;
        }
        outcome = await once(token);
      } catch {
        outcome = "broken";
      }
      if (ctrl.signal.aborted) return;
      setLive(false);
      if (outcome === "forbidden") return;
      if (outcome === "unauthorized") {
        // Одно обновление токена; второй 401 подряд — как обрыв, с паузой.
        if (!refreshed) {
          refreshed = true;
          const fresh = await deps.refresh().catch(() => null);
          if (ctrl.signal.aborted) return;
          if (fresh !== null) continue;
          // Не обновилось: вход кончился — следующий token() вернёт null;
          // нет связи — пауза, и на следующем 401 пробуем снова.
          refreshed = false;
        }
      } else {
        refreshed = false;
      }
      if (outcome === "bye") {
        attempt = 0;
        continue;
      }
      const delay = deps.retryMs[Math.min(attempt, deps.retryMs.length - 1)] ?? 30_000;
      attempt += 1;
      await sleep(delay, ctrl.signal);
    }
  }

  void run();
  return () => {
    ctrl.abort();
    setLive(false);
  };
}
