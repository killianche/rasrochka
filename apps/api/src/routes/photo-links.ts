// «Снять телефоном» (этап 5 плана каталога, D-059, D-068): QR в карточке
// товара открывает на телефоне страницу загрузки фото — без входа и приложения.
//   POST   /v1/org/products/:id/photo-link   новая ссылка (владелец, продавец); прежние — отозваны
//   DELETE /v1/org/products/:id/photo-link   отозвать эту ссылку (окно с QR закрыли)
//   GET    /v1/photo-link                     что за товар (с телефона)
//   POST   /v1/photo-link/photos              добавить снимок (с телефона)
// Секрет ссылки — 256 бит, в базе — только sha256. В QR он стоит после «#»:
// эта часть адреса не уходит на сервер сайта и в Referer; в API — заголовком
// X-Photo-Link (журнал пишет только метод и путь). Ссылка проверяется до
// чтения тела запроса, запросы с одного адреса ограничены по частоте — без
// рабочей ссылки 6 МБ никто не загрузит. Живёт 15 минут, один товар, до 10
// снимков; работает, пока тот, кто показал QR, — владелец или продавец этого
// магазина (photo_link_resolve); новая ссылка или закрытое окно отзывают прежнюю.
import { createHash, randomBytes } from "node:crypto";
import {
  PHOTO_MAX_BYTES,
  photoLinkInfoSchema,
  photoLinkSchema,
  productIdParamsSchema,
  productPhotoUploadSchema,
  THUMB_MAX_BYTES,
} from "@rasrochka/contracts";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import { photoLinks, products } from "../db/schema";
import { storeProductPhoto } from "../files/product-photo";
import { sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffWithRole } from "../http/staff";
import { BEARER } from "./auth";

const LIFETIME_MIN = 15;
const PER_LINK = 10;
/** Запросов с телефона в минуту с одного адреса (снимок раз в 2 с — с запасом). */
const PER_MINUTE = 60;

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const HEADER = "x-photo-link";
// Заголовок не описан в схеме маршрута: сгенерированный клиент сверяет его
// уже собранным объектом Headers и отверг бы. Проверяет сервер сам —
// в phoneGuard и при отзыве, до чтения тела.

const expired = () =>
  new ApiError(
    404,
    "photo_link.expired",
    "Ссылка устарела. Отсканируйте QR-код на компьютере ещё раз",
  );

interface Resolved {
  id: string;
  org_id: string;
  product_id: string;
  user_id: string;
  expires_at: Date;
  uploads: number;
  product_title: string;
  store_name: string;
  photos: number;
}

declare module "fastify" {
  interface FastifyRequest {
    /** Ссылка телефона, проверенная до чтения тела. */
    photoLink?: Resolved;
  }
}

/** Ссылка по секрету — функцией security definer; телефона нет в контексте RLS. */
async function resolve(db: Db, token: string): Promise<Resolved> {
  const { rows } = await withRlsContext(
    db,
    { userId: null, orgId: null, surface: "system" },
    (tx) =>
      tx.execute<Resolved & Record<string, unknown>>(
        sql`select * from public.photo_link_resolve(${hash(token)})`,
      ),
  );
  const link = rows[0];
  if (link === undefined) throw expired();
  return link;
}

const photosLeft = (link: Pick<Resolved, "uploads" | "photos">) =>
  Math.max(0, Math.min(PER_LINK - link.uploads, 10 - link.photos));

/** Секрет из заголовка X-Photo-Link; неверный — как устаревшая ссылка. */
function tokenOf(request: FastifyRequest): string {
  const token = request.headers[HEADER];
  if (typeof token !== "string" || !TOKEN.test(token)) throw expired();
  return token;
}

/** Скользящее окно по адресу: перебор и поток больших тел отсекаются до тела. */
class IpWindow {
  private readonly hits = new Map<string, number[]>();

  allow(ip: string, now = Date.now()): boolean {
    const recent = (this.hits.get(ip) ?? []).filter((t) => t > now - 60_000);
    recent.push(now);
    this.hits.set(ip, recent);
    if (this.hits.size > 10_000) {
      for (const [key, list] of this.hits) {
        if (list.every((t) => t <= now - 60_000)) this.hits.delete(key);
      }
    }
    return recent.length <= PER_MINUTE;
  }
}

export const photoLinkRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
  storage: FileStorage;
}> = async (app, { authenticate, db, storage }) => {
  const editorOf = (auth: Parameters<typeof staffWithRole>[0]) =>
    staffWithRole(
      auth,
      ["owner", "manager"],
      "org.editor_only",
      "Фото добавляют владелец и продавец",
    );

  const window = new IpWindow();
  /** Телефон: частота, формат секрета и сама ссылка — до разбора тела. */
  const phoneGuard = async (request: FastifyRequest) => {
    if (!window.allow(request.ip)) {
      throw new ApiError(
        429,
        "request.rate_limited",
        "Слишком часто. Подождите минуту и попробуйте снова",
        undefined,
        { "retry-after": "60" },
      );
    }
    request.photoLink = await resolve(db, tokenOf(request));
  };

  // ---------------------------------------------------------------- кабинет

  app.post(
    "/org/products/:id/photo-link",
    {
      onRequest: authenticate,
      schema: {
        operationId: "createPhotoLink",
        tags: ["products"],
        summary: "Ссылка «снять телефоном» для QR: 15 минут, этот товар, до 10 снимков",
        security: BEARER,
        params: productIdParamsSchema,
        response: { 201: photoLinkSchema, ...errors },
      },
    },
    async (request, reply) => {
      const staff = editorOf(authOf(request));
      const token = randomBytes(32).toString("base64url");
      const expiresAt = await request.withRls(async (tx) => {
        const [product] = await tx
          .select({ id: products.id })
          .from(products)
          .where(
            and(
              eq(products.id, request.params.id),
              eq(products.orgId, staff.orgId),
              isNull(products.archivedAt),
            ),
          );
        if (product === undefined) {
          throw new ApiError(404, "product.not_found", "Такого товара нет");
        }
        // Одна действующая ссылка на товар: прежний QR перестаёт работать.
        await tx
          .update(photoLinks)
          .set({ revokedAt: sql`now()` })
          .where(and(eq(photoLinks.productId, product.id), isNull(photoLinks.revokedAt)));
        const [link] = await tx
          .insert(photoLinks)
          .values({
            orgId: staff.orgId,
            productId: product.id,
            tokenHash: hash(token),
            createdBy: staff.userId,
            expiresAt: sql`now() + make_interval(mins => ${LIFETIME_MIN})`,
          })
          .returning({ expiresAt: photoLinks.expiresAt });
        return (link as { expiresAt: Date }).expiresAt;
      });
      reply.code(201);
      return {
        token,
        expiresAt: expiresAt.toISOString(),
        // Сколько осталось — по часам сервера: часы компьютера могут врать.
        expiresInSec: Math.max(0, Math.round((expiresAt.getTime() - Date.now()) / 1000)),
      };
    },
  );

  app.delete(
    "/org/products/:id/photo-link",
    {
      onRequest: authenticate,
      schema: {
        operationId: "revokePhotoLink",
        tags: ["products"],
        summary: "Отозвать эту ссылку «снять телефоном» (окно с QR закрыли)",
        security: BEARER,
        params: productIdParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const staff = editorOf(authOf(request));
      await request.withRls((tx) =>
        tx
          .update(photoLinks)
          .set({ revokedAt: sql`now()` })
          .where(
            and(
              eq(photoLinks.productId, request.params.id),
              eq(photoLinks.orgId, staff.orgId),
              // Только эту: окно закрыли и сразу открыли — новый QR не гаснет.
              eq(photoLinks.tokenHash, hash(tokenOf(request))),
              isNull(photoLinks.revokedAt),
            ),
          ),
      );
      reply.code(204);
      return null;
    },
  );

  // ---------------------------------------------------------------- телефон (без входа)

  app.get(
    "/photo-link",
    {
      onRequest: phoneGuard,
      schema: {
        operationId: "photoLinkInfo",
        tags: ["products"],
        summary: "Страница на телефоне: что за товар и сколько ещё снимков",
        response: {
          200: photoLinkInfoSchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const link = request.photoLink as Resolved;
      return {
        productTitle: link.product_title,
        storeName: link.store_name,
        photosLeft: photosLeft(link),
        expiresAt: new Date(link.expires_at).toISOString(),
      };
    },
  );

  app.post(
    "/photo-link/photos",
    {
      bodyLimit: 6 * 1024 * 1024,
      onRequest: phoneGuard,
      schema: {
        operationId: "photoLinkUpload",
        tags: ["products"],
        summary: "Снимок с телефона (телефон уменьшает его сам, как кабинет)",
        body: productPhotoUploadSchema,
        response: {
          201: z.object({ photosLeft: z.int() }),
          400: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const link = request.photoLink as Resolved;
      if (photosLeft(link) === 0) {
        throw new ApiError(
          409,
          "photo.limit",
          "Больше фото к этому товару добавить нельзя — уже 10",
        );
      }
      const image = Buffer.from(request.body.image, "base64");
      const thumb = Buffer.from(request.body.thumb, "base64");
      const imageType = sniffImage(image);
      const thumbType = sniffImage(thumb);
      if (imageType === null || thumbType === null) {
        throw new ApiError(400, "photo.not_image", "Это не фото. Сфотографируйте ещё раз");
      }
      if (image.length > PHOTO_MAX_BYTES || thumb.length > THUMB_MAX_BYTES) {
        throw new ApiError(400, "photo.too_large", "Фото слишком большое");
      }
      // Пишем от имени того, кто показал QR, в его магазине — под RLS и триггерами.
      const left = await withRlsContext(
        db,
        { userId: link.user_id, orgId: link.org_id, surface: "business" },
        async (tx) => {
          const [counted] = await tx
            .update(photoLinks)
            .set({ uploads: sql`${photoLinks.uploads} + 1` })
            .where(
              and(
                eq(photoLinks.id, link.id),
                isNull(photoLinks.revokedAt),
                gt(photoLinks.expiresAt, sql`now()`),
                sql`${photoLinks.uploads} < ${PER_LINK}`,
              ),
            )
            .returning({ uploads: photoLinks.uploads });
          // Не прошло — время вышло или параллельные снимки уже дошли до 10.
          if (counted === undefined) {
            const [now] = await tx
              .select({ uploads: photoLinks.uploads })
              .from(photoLinks)
              .where(eq(photoLinks.id, link.id));
            if ((now?.uploads ?? 0) >= PER_LINK) {
              throw new ApiError(409, "photo.limit", "С этой ссылки уже отправлено 10 фото");
            }
            throw expired();
          }
          const stored = await storeProductPhoto(tx, storage, {
            orgId: link.org_id,
            userId: link.user_id,
            productId: link.product_id,
            image,
            thumb,
            imageType,
            thumbType,
          });
          if (stored === null) throw expired();
          await tx
            .update(products)
            .set({ updatedAt: sql`now()` })
            .where(eq(products.id, link.product_id));
          return photosLeft({ uploads: counted.uploads, photos: link.photos + 1 });
        },
      ).catch((error: unknown) => {
        const code = (error as { cause?: { code?: string } }).cause?.code;
        if (code === "RS413") {
          throw new ApiError(409, "photo.limit", "У товара уже 10 фото — больше добавить нельзя");
        }
        throw error;
      });
      reply.code(201);
      return { photosLeft: left };
    },
  );
};
