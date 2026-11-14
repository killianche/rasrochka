// Онлайн-оплата взноса через ЮKassa магазина (фаза 4, п. 1, D-135; docs/12 §6).
//
//   GET    /v1/org/online-pay                      настройка магазина и последние оплаты (владелец)
//   PUT    /v1/org/online-pay                      подключить: shopId + ключ (проверка у ЮKassa)
//   DELETE /v1/org/online-pay                      выключить (ключ стирается)
//   POST   /v1/me/contracts/:id/online-payments    покупатель: начать оплату (Idempotency-Key)
//   GET    /v1/me/online-payments/:id              покупатель: статус после возврата
//   POST   /v1/webhooks/payments/:provider         уведомление провайдера (ЮKassa: IP + повторный запрос)
//   GET    /v1/online-pay/demo/:providerId         страница «Оплатить (демо)» — только ONLINE_PAY_FAKE=1
//   POST   /v1/online-pay/demo/:providerId/:action оплатить / отказаться (демо) → тот же обработчик уведомления
import { BlockList, isIP } from "node:net";
import {
  contractIdParamsSchema,
  onlinePayIdParamsSchema,
  onlinePaymentSchema,
  onlinePayStartBodySchema,
  onlinePayStartResultSchema,
  onlinePayWebhookBodySchema,
  onlinePayWebhookParamsSchema,
  orgOnlinePayBodySchema,
  orgOnlinePaySchema,
} from "@rasrochka/contracts";
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { colors, radius } from "@rasrochka/tokens";
import { sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import type { FakeProvider } from "../online-pay/fake";
import { ProviderAuthError, ProviderError } from "../online-pay/provider";
import { type OnlinePayService, rethrowOnlinePay } from "../online-pay/service";
import { YOOKASSA_NOTIFY_IPS } from "../online-pay/yookassa";
import { BEARER } from "./auth";
import { esc } from "./share";

const T = t.onlinePay;
const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  422: errorResponseSchema,
  429: errorResponseSchema,
  502: errorResponseSchema,
  503: errorResponseSchema,
} as const;

type Json = Record<string, unknown>;
const iso = (v: unknown) => new Date(String(v)).toISOString();

/** Адреса уведомлений ЮKassa — одним списком (IPv4 и IPv6). */
export function yookassaIps(): BlockList {
  const list = new BlockList();
  for (const cidr of YOOKASSA_NOTIFY_IPS) {
    const [net, bits] = cidr.split("/") as [string, string];
    const family = isIP(net) === 6 ? "ipv6" : "ipv4";
    list.addSubnet(net, Number(bits), family);
  }
  return list;
}

function fromYooKassa(list: BlockList, ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const family = isIP(v4);
  if (family === 0) return false;
  return list.check(v4, family === 6 ? "ipv6" : "ipv4");
}

/** Ключ повтора нажатия «Оплатить» (UUID), как у кассы. */
function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new ApiError(400, "payment.idempotency_required", t.api.contracts.idempotencyRequired);
  }
  return key;
}

const ATTEMPT_COLUMNS = sql`o.id, o.contract_id, o.amount, o.status, o.confirmation_url, o.payment_id, o.problem`;
const toView = (r: Json) => ({
  id: String(r.id),
  contractId: String(r.contract_id),
  amountKop: Number(r.amount),
  status: r.status as never,
  confirmationUrl: r.status === "pending" ? ((r.confirmation_url as string | null) ?? null) : null,
  paymentId: (r.payment_id as string | null) ?? null,
  problem: (r.problem as never) ?? null,
});

/** Отказ функций магазина (роль, статус магазина) — словами магазина, не покупателя. */
function rethrowOrg(error: unknown): never {
  if (sqlState(error) === "42501") {
    throw new ApiError(403, "online_pay.not_allowed", T.api.notAllowed);
  }
  rethrowOnlinePay(error);
}

export interface OnlinePayRoutesOptions {
  authenticate: onRequestHookHandler;
  service: OnlinePayService;
  /** Выдуманный провайдер — только ONLINE_PAY_FAKE=1 (демо) и тесты. */
  fake: FakeProvider | null;
  apiPublicUrl: string | null;
  clientAppUrl: string | null;
}

export const onlinePayRoutes: FastifyPluginAsyncZod<OnlinePayRoutesOptions> = async (
  app,
  { authenticate, service, fake, apiPublicUrl, clientAppUrl },
) => {
  const allowed = yookassaIps();

  /** Уведомление провайдера: проверить у провайдера и провести. Один путь для ЮKassa и демо. */
  const notify = async (provider: string, providerPaymentId: string) =>
    service.verify({ provider, providerPaymentId });

  // ---------------------------------------------------------------- кабинет: владелец
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    const settings = async (request: FastifyRequest, tx: DbTx) => {
      const { rows } = await tx.execute<Json>(sql`
        select a.provider, a.shop_id, a.test_mode, a.receipts, a.enabled, a.connected_at,
               u.display_name as connected_by_name
          from public.org_online_pay a left join public.users u on u.id = a.connected_by
         where a.org_id = public.app_org()`);
      const { rows: attempts } = await tx.execute<Json>(sql`
        select ${ATTEMPT_COLUMNS}, o.created_at, c.number
          from public.online_payments o join public.contracts c on c.id = o.contract_id
         where o.org_id = public.app_org()
         order by (o.problem is not null) desc, o.created_at desc limit 30`);
      const a = rows[0];
      const on = a?.enabled === true;
      const origin = apiPublicUrl ?? `${request.protocol}://${request.host}`;
      return {
        enabled: on,
        provider: on ? (a?.provider as "yookassa" | "fake") : null,
        shopId: on ? String(a?.shop_id) : null,
        testMode: on && a?.test_mode === true,
        receipts: on && a?.receipts === true,
        connectedAt: on && a?.connected_at ? iso(a.connected_at) : null,
        connectedByName: on ? ((a?.connected_by_name as string | null) ?? null) : null,
        webhookUrl: `${origin.replace(/\/+$/, "")}/v1/webhooks/payments/yookassa`,
        fakeAvailable: fake !== null,
        attempts: attempts.map((r) => ({
          ...toView(r),
          confirmationUrl: null,
          number: String(r.number),
          createdAt: iso(r.created_at),
        })),
      };
    };

    org.get(
      "/org/online-pay",
      {
        config: { action: "org.onlinePay" },
        schema: {
          operationId: "getOrgOnlinePay",
          tags: ["online-pay"],
          summary:
            "Онлайн-оплата магазина: подключена ли, адрес уведомлений, последние оплаты (владелец)",
          security: BEARER,
          response: { 200: orgOnlinePaySchema, ...errors },
        },
      },
      async (request) => request.withRls((tx) => settings(request, tx)),
    );

    org.put(
      "/org/online-pay",
      {
        config: { action: "org.onlinePay" },
        schema: {
          operationId: "setOrgOnlinePay",
          tags: ["online-pay"],
          summary:
            "Подключить онлайн-оплату: shopId и секретный ключ ЮKassa магазина (проверяются у ЮKassa, ключ хранится зашифрованным и не возвращается)",
          security: BEARER,
          body: orgOnlinePayBodySchema,
          response: { 200: orgOnlinePaySchema, ...errors },
        },
      },
      async (request) => {
        const auth = authOf(request);
        const orgId = auth.orgId;
        if (orgId === null) throw new ApiError(403, "org.required", t.api.org.notFound);
        const { provider: name, shopId, secret } = request.body;
        const provider = service.providers.get(name);
        if (provider === null || (name === "fake" && fake === null)) {
          throw new ApiError(422, "online_pay.fake_off", T.api.fakeOff);
        }
        if (name === "yookassa" && !secret) {
          throw new ApiError(400, "online_pay.secret_required", T.api.badKey, [
            { field: "body.secret", code: "required", message: T.api.badKey },
          ]);
        }
        const plain = name === "fake" ? null : (secret ?? null);
        let info: { ok: boolean; test: boolean; receipts: boolean };
        try {
          info = await provider.checkAccount({ provider: name, shopId, secret: plain });
        } catch (error) {
          if (error instanceof ProviderAuthError)
            throw new ApiError(422, "online_pay.bad_key", T.api.badKey);
          if (error instanceof ProviderError)
            throw new ApiError(502, "online_pay.provider_down", T.api.providerDown);
          throw error;
        }
        if (!info.ok) throw new ApiError(422, "online_pay.bad_key", T.api.badKey);
        // На проде тестовый магазин ЮKassa не подключить: тестовая карта гасила бы долг без денег.
        if (info.test && name === "yookassa" && !service.allowTest) {
          throw new ApiError(422, "online_pay.test_shop", T.api.testShop);
        }
        const sealed = plain === null ? null : service.sealSecret(orgId, plain);
        return request
          .withRls(async (tx) => {
            await tx.execute(sql`select public.org_online_pay_set(${name}, ${shopId}, ${sealed}::bytea,
                                  ${info.receipts}, ${info.test})`);
            return settings(request, tx);
          })
          .catch(rethrowOrg);
      },
    );

    org.delete(
      "/org/online-pay",
      {
        config: { action: "org.onlinePay" },
        schema: {
          operationId: "disableOrgOnlinePay",
          tags: ["online-pay"],
          summary: "Выключить онлайн-оплату: кнопка у покупателей пропадает, ключ стирается",
          security: BEARER,
          response: { 200: orgOnlinePaySchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await tx.execute(sql`select public.org_online_pay_disable()`);
            return settings(request, tx);
          })
          .catch(rethrowOrg),
    );
  });

  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    me.post(
      "/me/contracts/:id/online-payments",
      {
        schema: {
          operationId: "startOnlinePayment",
          tags: ["online-pay"],
          summary:
            "Покупатель: оплатить онлайн свой договор — сумма от 1 ₽ до остатка; ответ — ссылка на страницу оплаты",
          description:
            "Обязателен заголовок Idempotency-Key (UUID, один на нажатие «Оплатить»). Повтор с тем же ключом — та же попытка (replay: true).",
          security: BEARER,
          params: contractIdParamsSchema,
          body: onlinePayStartBodySchema,
          response: { 200: onlinePayStartResultSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        const r = await service.start(
          (fn) => request.withRls(fn),
          request.params.id,
          BigInt(request.body.amountKop),
          key,
        );
        return {
          id: r.id,
          contractId: r.contractId,
          amountKop: r.amountKop,
          status: r.status as never,
          confirmationUrl: r.status === "pending" ? r.confirmationUrl : null,
          paymentId: r.paymentId,
          problem: (r.problem as never) ?? null,
          replay: r.replay,
        };
      },
    );

    me.get(
      "/me/online-payments/:id",
      {
        schema: {
          operationId: "getMyOnlinePayment",
          tags: ["online-pay"],
          summary:
            "Покупатель: статус своей оплаты после возврата со страницы оплаты (сервер сам спросит провайдера)",
          security: BEARER,
          params: onlinePayIdParamsSchema,
          response: { 200: onlinePaymentSchema, ...errors },
        },
      },
      async (request) => {
        const read = () =>
          request.withRls(async (tx) => {
            const { rows } = await tx.execute<Json>(
              sql`select ${ATTEMPT_COLUMNS} from public.online_payments o where o.id = ${request.params.id}::uuid`,
            );
            return rows[0];
          });
        // Своя попытка — по RLS (свой договор, свой вход); чужая — 404.
        const row = await read();
        if (row === undefined) throw new ApiError(404, "online_pay.not_found", T.api.notFound);
        if (row.status !== "pending") return toView(row);
        await service.verify({ attemptId: request.params.id }, { throttle: true });
        return toView((await read()) ?? row);
      },
    );
  });

  // ---------------------------------------------------------------- уведомление провайдера
  app.withTypeProvider<ZodTypeProvider>().post(
    "/webhooks/payments/:provider",
    {
      schema: {
        operationId: "onlinePayWebhook",
        tags: ["online-pay"],
        summary:
          "Уведомление провайдера оплаты. ЮKassa: только с её адресов; статус и сумма — повторным запросом в ЮKassa",
        params: onlinePayWebhookParamsSchema,
        body: onlinePayWebhookBodySchema,
        response: {
          200: z.object({ ok: z.boolean() }),
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const { provider } = request.params;
      if (provider === "fake" && fake === null) {
        throw new ApiError(404, "online_pay.not_found", T.api.notFound);
      }
      if (provider === "yookassa" && !fromYooKassa(allowed, request.ip)) {
        request.log.warn({ ip: request.ip }, "онлайн-оплата: уведомление не с адреса ЮKassa");
        throw new ApiError(403, "online_pay.forbidden", t.api.request.invalid);
      }
      // Чужой платёж магазина (другая интеграция на том же адресе) — 200: ЮKassa не повторяет.
      const done = await notify(provider, request.body.object.id);
      return { ok: done !== null };
    },
  );

  // ---------------------------------------------------------------- демо-оплата
  if (fake === null) return;
  const back = (url: string) =>
    clientAppUrl !== null && url.startsWith(`${clientAppUrl.replace(/\/+$/, "")}/`) ? url : "/";
  const formAction = clientAppUrl ? `'self' ${new URL(clientAppUrl).origin}` : "'self'";
  const sendHtml = (reply: FastifyReply, status: 200 | 404, html: string) =>
    reply
      .code(status)
      .header("content-type", "text/html; charset=utf-8")
      .header(
        "content-security-policy",
        `default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action ${formAction}; frame-ancestors 'none'`,
      )
      .header("x-content-type-options", "nosniff")
      .header("x-robots-tag", "noindex")
      .header("referrer-policy", "no-referrer")
      .header("cache-control", "no-store")
      .send(html);

  await app.register(async (demo) => {
    // Кнопки страницы — обычные формы без полей: тело не нужно.
    demo.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string" },
      (_req, _body, done) => done(null, {}),
    );
    const params = z.object({ providerId: z.string().regex(/^fake-[0-9a-f-]{36}$/) });

    demo.get(
      "/online-pay/demo/:providerId",
      { schema: { params, hide: true } },
      async (request, reply) => {
        const p = fake.find((request.params as z.infer<typeof params>).providerId);
        if (p === null || p.status !== "pending") {
          return sendHtml(reply, 404, demoPage({ expired: true, back: back(p?.returnUrl ?? "/") }));
        }
        return sendHtml(
          reply,
          200,
          demoPage({
            expired: false,
            id: p.id,
            amount: formatRub(p.amountKop),
            description: p.description,
            back: back(p.returnUrl),
          }),
        );
      },
    );

    demo.post(
      "/online-pay/demo/:providerId/:action",
      {
        schema: {
          params: params.extend({ action: z.enum(["pay", "cancel"]) }),
          hide: true,
        },
      },
      async (request, reply) => {
        const { providerId, action } = request.params as {
          providerId: string;
          action: "pay" | "cancel";
        };
        const p = fake.find(providerId);
        if (p === null) {
          return sendHtml(reply, 404, demoPage({ expired: true, back: "/" }));
        }
        fake.settle(providerId, action === "pay" ? "succeeded" : "canceled");
        // Как настоящее уведомление провайдера: тот же обработчик и проверка статуса.
        await notify("fake", providerId);
        return reply.redirect(back(p.returnUrl), 303);
      },
    );
  });
};

function demoPage(
  p:
    | { expired: true; back: string }
    | { expired: false; id: string; amount: string; description: string; back: string },
): string {
  const c = colors.light;
  const D = T.demo;
  const body = p.expired
    ? `<p>${esc(D.expired)}</p><a class="ghost" href="${esc(p.back)}">${esc(D.back)}</a>`
    : `<p class="note">${esc(D.note)}</p>
       <p class="sum">${esc(D.amount(p.amount))}</p>
       <p>${esc(p.description)}</p>
       <form method="post" action="${esc(p.id)}/pay"><button class="pay" type="submit">${esc(D.pay)}</button></form>
       <form method="post" action="${esc(p.id)}/cancel"><button class="ghost" type="submit">${esc(D.cancel)}</button></form>`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(D.title)}</title>
<style>
body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;background:${c.surface2};color:${c.ink}}
main{max-width:420px;margin:48px auto;padding:24px;background:${c.surface};border-radius:${radius.lg}px;border:1px solid ${c.hairline}}
h1{font-size:22px;margin:0 0 12px}
.note{background:${c.warningSoft};color:${c.warningInk};padding:10px 12px;border-radius:${radius.md}px;font-size:14px}
.sum{font-size:28px;font-weight:700;margin:20px 0 4px;font-variant-numeric:tabular-nums}
form{margin:0}
button,a.ghost{display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:14px;border-radius:${radius.md}px;font-size:16px;font-weight:600;text-align:center;text-decoration:none;cursor:pointer}
.pay{background:${c.brand};color:${c.onBrand};border:0}
.ghost{background:transparent;color:${c.ink};border:1px solid ${c.hairline}}
</style></head><body><main><h1>${esc(D.title)}</h1>${body}</main></body></html>`;
}
