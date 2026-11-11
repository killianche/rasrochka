// Живое «Сегодня» (спринт 1.2, docs/12 «Реальное время»):
//   GET /v1/org/events   поток событий своего магазина (text/event-stream)
//
// Вход — обычный Bearer (кабинет читает поток через fetch, не EventSource),
// право — today.view. В потоке нет данных — только «в магазине изменилось»:
// экран перечитывает своё обычными запросами со своими правами. Поток живёт
// 80–100 % LIVE.streamMaxSec (разброс — чтобы кабинеты не переподключались
// разом): дальше кабинет переподключается и проходит проверку входа заново
// (выход, отключение сотрудника, блокировка магазина).
//
// События: ready — подписка действует; changed — что-то изменилось (сигналы
// за COALESCE_MS склеиваются); gap — связь API с базой рвалась, перечитать
// всё; bye — сервер закрывает поток по сроку. Медленный клиент (буфер сокета
// полон) поток теряет: переподключится и перечитает всё сам.
import { LIVE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { OrgEventHub } from "../events/org-events";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

/** Лимиты потока; по умолчанию — LIVE из @rasrochka/rules. */
export type LiveLimits = Partial<
  Record<"streamMaxSec" | "heartbeatSec" | "perSession" | "perOrg", number>
>;

/** Сигналы за это время — одним кадром changed, мс. */
const COALESCE_MS = 300;

function frame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export const eventRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  hub: OrgEventHub;
  limits?: LiveLimits;
}> = async (app, { authenticate, hub, limits }) => {
  const rules = { ...LIVE, ...limits };
  // Потоки на сессию и на магазин — считаем с начала запроса, а не после
  // подписки: пачка параллельных запросов лимит не обойдёт.
  const bySession = new Map<string, number>();
  const byOrg = new Map<string, number>();
  const take = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  const give = (map: Map<string, number>, key: string) => {
    const left = (map.get(key) ?? 1) - 1;
    if (left > 0) map.set(key, left);
    else map.delete(key);
  };
  // Открытые потоки: при остановке сервера закрываем их сами, иначе
  // app.close() ждал бы, пока каждый доживёт до своего срока. Запросы, что
  // ещё подписываются, увидят shuttingDown и ответят 503.
  const streams = new Set<() => void>();
  let shuttingDown = false;
  app.addHook("preClose", async () => {
    shuttingDown = true;
    for (const close of [...streams]) close();
  });
  const unavailable = () => new ApiError(503, "events.unavailable", t.api.request.internal);

  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/events",
      {
        config: { action: "today.view" },
        schema: {
          operationId: "streamOrgEvents",
          tags: ["payments"],
          summary:
            "Поток событий магазина (text/event-stream): ready, changed, gap, bye — экран перечитывает данные сам",
          security: BEARER,
          response: {
            401: errorResponseSchema,
            403: errorResponseSchema,
            429: errorResponseSchema,
            503: errorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        if (shuttingDown) throw unavailable();
        const auth = authOf(request);
        const { orgId } = staffOf(auth);
        const { sessionId } = auth;
        if (
          (bySession.get(sessionId) ?? 0) >= rules.perSession ||
          (byOrg.get(orgId) ?? 0) >= rules.perOrg
        ) {
          throw new ApiError(429, "events.too_many", t.api.request.rateLimited, undefined, {
            "Retry-After": "30",
          });
        }
        take(bySession, sessionId);
        take(byOrg, orgId);

        const raw = reply.raw;
        let done = false;
        let unsubscribe: (() => void) | null = null;
        let coalesce: NodeJS.Timeout | null = null;
        const timers: NodeJS.Timeout[] = [];
        // Освободить всё, кроме ответа: до hijack ответ отправляет Fastify.
        const release = () => {
          if (done) return;
          done = true;
          streams.delete(close);
          for (const timer of timers) clearTimeout(timer);
          if (coalesce !== null) clearTimeout(coalesce);
          unsubscribe?.();
          give(bySession, sessionId);
          give(byOrg, orgId);
        };
        function close() {
          release();
          if (!raw.writableEnded) raw.end();
        }
        const send = (chunk: string) => {
          if (done || raw.writableEnded) return;
          // Буфер сокета полон — клиент не успевает читать (уснул, плохая сеть):
          // не копим кадры в памяти, закрываем; он переподключится и перечитает.
          if (!raw.write(chunk)) close();
        };

        try {
          unsubscribe = await hub.subscribe(orgId, {
            onEvent: () => {
              coalesce ??= setTimeout(() => {
                coalesce = null;
                send(frame("changed", {}));
              }, COALESCE_MS);
            },
            onGap: () => send(frame("gap", {})),
          });
        } catch (error) {
          release();
          request.log.warn({ err: error }, "поток событий: нет подписки");
          throw unavailable();
        }
        if (shuttingDown) {
          release();
          throw unavailable();
        }
        // Клиент ушёл, пока подписывались: отвечать некому.
        if (request.raw.destroyed) {
          release();
          reply.hijack();
          return reply;
        }

        streams.add(close);
        reply.hijack();
        raw.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-store",
          connection: "keep-alive",
          // nginx и похожие прокси не копят поток в буфере.
          "x-accel-buffering": "no",
        });
        raw.on("close", close);
        const lifeMs = rules.streamMaxSec * 1000 * (0.8 + 0.2 * Math.random());
        send(
          frame("ready", { maxSec: Math.ceil(lifeMs / 1000), heartbeatSec: rules.heartbeatSec }),
        );
        timers.push(setInterval(() => send(": \n\n"), rules.heartbeatSec * 1000));
        timers.push(
          setTimeout(() => {
            send(frame("bye", {}));
            close();
          }, lifeMs),
        );
        return reply;
      },
    );
  });
};
