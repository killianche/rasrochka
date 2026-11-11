// Сигналы «в магазине изменились платежи или договоры» из базы (0048,
// pg_notify('org_events', <id магазина>)) — подписчикам этого магазина. Одно
// подключение LISTEN на процесс API, открывается с первым подписчиком; раз в
// PULSE_MS оно проверяется запросом (тихий обрыв TCP ошибки не даёт).
// Оборвалось — переподключаемся с паузой, а подписчикам говорим «обрыв»: пока
// нас не было, сигналы терялись, и экран должен перечитать данные сам.
import type { FastifyBaseLogger } from "fastify";
import type pg from "pg";

export const ORG_EVENTS_CHANNEL = "org_events";

/** Проверка подключения LISTEN: шаг и сколько ждать ответа, мс. */
const PULSE_MS = 30_000;
const PULSE_TIMEOUT_MS = 10_000;

export interface OrgEventListener {
  /** В магазине что-то изменилось. */
  onEvent(): void;
  /** Подключение к базе оборвалось: сигналы могли потеряться. */
  onGap(): void;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Разбор сигнала базы: id магазина; чужой формат — null. */
export function parseOrgSignal(payload: string | undefined): string | null {
  if (payload === undefined || !GUID.test(payload)) return null;
  return payload.toLowerCase();
}

export class OrgEventHub {
  private readonly byOrg = new Map<string, Set<OrgEventListener>>();
  private client: pg.PoolClient | null = null;
  private connecting: Promise<void> | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private pulseTimer: NodeJS.Timeout | null = null;
  private retryStep = 0;
  private stopped = false;

  constructor(
    private readonly pool: pg.Pool,
    private readonly log: FastifyBaseLogger,
    private readonly retryMs: readonly number[] = [1_000, 3_000, 10_000, 30_000],
  ) {}

  /** Подписчиков у магазина сейчас (для лимита на магазин). */
  count(orgId: string): number {
    return this.byOrg.get(orgId)?.size ?? 0;
  }

  /**
   * Подписка магазина; промис — когда LISTEN действует (сигналы после него
   * не потеряются). Возвращает отписку.
   */
  async subscribe(orgId: string, listener: OrgEventListener): Promise<() => void> {
    const key = orgId.toLowerCase();
    let set = this.byOrg.get(key);
    if (set === undefined) {
      set = new Set();
      this.byOrg.set(key, set);
    }
    set.add(listener);
    const unsubscribe = () => {
      const current = this.byOrg.get(key);
      current?.delete(listener);
      if (current?.size === 0) this.byOrg.delete(key);
      if (this.byOrg.size === 0) this.release();
    };
    try {
      await this.ensureListening();
    } catch (error) {
      unsubscribe();
      throw error;
    }
    return unsubscribe;
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.byOrg.clear();
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    await this.connecting?.catch(() => undefined);
    this.release();
  }

  private ensureListening(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error("поток событий остановлен"));
    if (this.client !== null) return Promise.resolve();
    this.connecting ??= this.connect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async connect(): Promise<void> {
    const client = await this.pool.connect();
    try {
      client.on("notification", (message) => this.dispatch(message));
      client.on("error", (error) => this.broken(client, error));
      await client.query(`listen ${ORG_EVENTS_CHANNEL}`);
    } catch (error) {
      client.removeAllListeners("notification");
      client.release(true);
      throw error;
    }
    // Пока подключались, все отписались или процесс останавливается.
    if (this.stopped || this.byOrg.size === 0) {
      client.removeAllListeners("notification");
      client.release(true);
      return;
    }
    this.client = client;
    this.retryStep = 0;
    this.startPulse(client);
  }

  /** Раз в PULSE_MS — запрос по подключению LISTEN; нет ответа — обрыв. */
  private startPulse(client: pg.PoolClient): void {
    this.stopPulse();
    this.pulseTimer = setInterval(() => {
      let timeout: NodeJS.Timeout | undefined;
      const late = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("LISTEN не ответил")), PULSE_TIMEOUT_MS);
      });
      Promise.race([client.query("select 1"), late])
        .catch((error: unknown) =>
          this.broken(client, error instanceof Error ? error : new Error(String(error))),
        )
        .finally(() => clearTimeout(timeout));
    }, PULSE_MS);
    this.pulseTimer.unref();
  }

  private stopPulse(): void {
    if (this.pulseTimer !== null) clearInterval(this.pulseTimer);
    this.pulseTimer = null;
  }

  private dispatch(message: pg.Notification): void {
    if (message.channel !== ORG_EVENTS_CHANNEL) return;
    const orgId = parseOrgSignal(message.payload);
    if (orgId === null) {
      this.log.warn({ channel: message.channel }, "сигнал org_events в чужом формате");
      return;
    }
    for (const listener of [...(this.byOrg.get(orgId) ?? [])])
      this.safely(() => listener.onEvent());
  }

  /** Сбой одного подписчика не мешает остальным и не уходит в pg. */
  private safely(run: () => void): void {
    try {
      run();
    } catch (error) {
      this.log.warn({ err: error }, "подписчик org_events упал");
    }
  }

  private broken(client: pg.PoolClient, error: Error): void {
    if (this.client !== client) return;
    this.log.warn({ err: error }, "LISTEN org_events оборвался");
    this.client = null;
    this.stopPulse();
    client.removeAllListeners("notification");
    client.removeAllListeners("error");
    client.on("error", () => undefined);
    client.release(error);
    for (const set of [...this.byOrg.values()]) {
      for (const listener of [...set]) this.safely(() => listener.onGap());
    }
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.stopped || this.byOrg.size === 0 || this.retryTimer !== null) return;
    const delay = this.retryMs[Math.min(this.retryStep, this.retryMs.length - 1)] ?? 30_000;
    this.retryStep += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.ensureListening().catch((error: unknown) => {
        this.log.warn({ err: error }, "LISTEN org_events: повтор не удался");
        this.scheduleRetry();
      });
    }, delay);
    this.retryTimer.unref();
  }

  /** Подписчиков не осталось — подключение возвращаем в пул (без LISTEN). */
  private release(): void {
    const client = this.client;
    if (client === null) return;
    this.client = null;
    this.stopPulse();
    client.removeAllListeners("notification");
    client.removeAllListeners("error");
    // Ошибка закрываемого соединения — уже не наша забота, но без слушателя
    // она уронила бы процесс.
    client.on("error", () => undefined);
    // Сброс соединения, а не UNLISTEN: пул не получит подключение с подпиской.
    client.release(true);
  }
}
