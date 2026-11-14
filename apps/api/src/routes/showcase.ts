// Витрина своего магазина в кабинете (E3.1, D-128): логотип. Картинка — как
// фото товаров (files, bucket catalog, подписанные ссылки); браузер обрезает
// её до квадрата и уменьшает, сервер проверяет тип по байтам, вес и что это
// квадрат в границах STORE_LOGO. Права — владелец (org.showcase), магазин —
// только свой (RLS orgs_business_update + orgs_logo_guard в базе, 0070).

import { orgLogoBodySchema, orgShowcaseSchema } from "@rasrochka/contracts";
import { STORE_LOGO } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { DbTx } from "../db/client";
import { imageSize } from "../files/image-size";
import { insertCatalogFiles } from "../files/product-photo";
import { type SignedFileUrls, sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
};

/** Проверка картинки логотипа: тип по байтам, вес, квадрат и сторона в границах. */
export function checkLogo(image: Buffer): string {
  const mime = sniffImage(image);
  const box = mime === null ? null : imageSize(image);
  if (mime === null || box === null) {
    throw new ApiError(400, "photo.not_image", t.api.photos.notImage);
  }
  if (image.length > STORE_LOGO.maxBytes) {
    throw new ApiError(
      400,
      "logo.too_large",
      t.api.logo.tooLarge(Math.floor(STORE_LOGO.maxBytes / 1024)),
    );
  }
  if (Math.abs(box.width - box.height) > STORE_LOGO.squareTolerance) {
    throw new ApiError(400, "logo.not_square", t.api.logo.notSquare);
  }
  const side = Math.min(box.width, box.height);
  if (side < STORE_LOGO.minSide || Math.max(box.width, box.height) > STORE_LOGO.maxSide) {
    throw new ApiError(400, "logo.side", t.api.logo.side(STORE_LOGO.minSide, STORE_LOGO.maxSide));
  }
  return mime;
}

export const showcaseRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  urls: SignedFileUrls;
}> = async (app, { authenticate, storage, urls }) => {
  app.addHook("onRequest", authenticate);

  /** Витрина своего магазина (RLS orgs_member_read: только свой). */
  async function showcase(tx: DbTx) {
    const { rows } = await tx.execute<{
      logo: string | null;
      pending: string | null;
      note: string | null;
      listed: boolean;
    }>(
      sql`select public.app_org_logo(o.id) as logo, f.id as pending, o.logo_note as note,
                 o.is_listed as listed
            from public.orgs o
            left join public.files f on f.id = o.logo_pending_file_id and f.deleted_at is null
           where o.id = public.app_org()`,
    );
    const row = rows[0];
    if (row === undefined) throw new ApiError(404, "org.not_found", t.api.org.notFound);
    return {
      logoUrl: row.logo === null ? null : urls.url(row.logo),
      pendingLogoUrl: row.pending === null ? null : urls.url(row.pending),
      logoReason: row.note,
      listed: row.listed,
    };
  }

  const lockOrg = (tx: DbTx) =>
    tx.execute(sql`select 1 from public.orgs where id = public.app_org() for update`);

  /** Загрузка и удаление логотипа — в журнал магазина. */
  const audit = (tx: DbTx, action: "org.logo_upload" | "org.logo_remove", fileId: string | null) =>
    tx.execute(sql`
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
      values (public.app_user(), public.app_org(),
              ${action}, 'org', public.app_org(),
              ${JSON.stringify({ fileId })}::jsonb)`);

  /** Файлы логотипа — удалёнными (байты остаются, как у убранных фото товаров). */
  async function dropFiles(tx: DbTx, which: "pending" | "all") {
    await tx.execute(sql`
      update public.files f set deleted_at = now()
        from public.orgs o
       where o.id = public.app_org() and f.deleted_at is null
         and (f.id = o.logo_pending_file_id
              or (${which === "all"} and f.id = o.logo_file_id))`);
  }

  app.get(
    "/org/showcase",
    {
      config: { action: "org.showcase" },
      schema: {
        operationId: "getOrgShowcase",
        tags: ["orgs"],
        summary: "Витрина своего магазина: логотип, логотип на проверке, причина отказа (владелец)",
        security: BEARER,
        response: { 200: orgShowcaseSchema, ...errors },
      },
    },
    async (request) => request.withRls(showcase),
  );

  app.put(
    "/org/showcase/logo",
    {
      config: { action: "org.showcase" },
      bodyLimit: Math.ceil((STORE_LOGO.maxBytes * 4) / 3) + 64 * 1024,
      schema: {
        operationId: "setOrgLogo",
        tags: ["orgs"],
        summary: "Логотип магазина на проверку площадки: квадрат JPEG, PNG или WebP",
        security: BEARER,
        body: orgLogoBodySchema,
        response: { 200: orgShowcaseSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId, userId } = staffOf(authOf(request));
      const image = Buffer.from(request.body.image, "base64");
      const mime = checkLogo(image);
      return request.withRls(async (tx) => {
        // Замок на магазин — до пометки старого файла: решение площадки по
        // логотипу на проверке идёт либо до, либо после (ревью E3.3).
        await lockOrg(tx);
        const [file] = await insertCatalogFiles(tx, orgId, userId, [{ bytes: image, mime }]);
        if (file === undefined) throw new Error("логотип: файл не записан");
        // Новый — на проверку площадки (D-129); покупатели видят прежний.
        await dropFiles(tx, "pending");
        await tx.execute(
          sql`update public.orgs set logo_pending_file_id = ${file.id}::uuid where id = public.app_org()`,
        );
        await audit(tx, "org.logo_upload", file.id);
        // Байты — последними: сбой записи откатывает и учёт.
        await storage.put(file.key, file.bytes);
        return showcase(tx);
      });
    },
  );

  app.delete(
    "/org/showcase/logo",
    {
      config: { action: "org.showcase" },
      schema: {
        operationId: "deleteOrgLogo",
        tags: ["orgs"],
        summary: "Убрать логотип магазина и логотип на проверке — у покупателя снова инициалы",
        security: BEARER,
        response: { 200: orgShowcaseSchema, ...errors },
      },
    },
    async (request) =>
      request.withRls(async (tx) => {
        await lockOrg(tx);
        await dropFiles(tx, "all");
        await tx.execute(
          sql`update public.orgs set logo_file_id = null, logo_pending_file_id = null
               where id = public.app_org()`,
        );
        await audit(tx, "org.logo_remove", null);
        return showcase(tx);
      }),
  );
};
