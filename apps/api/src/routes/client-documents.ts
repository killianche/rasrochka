// Фото документов клиента (E1.3б, D-049; 08 §3 «Клиент»):
//   GET    /v1/org/clients/:personId/documents                  размытые превью (без полного снимка)
//   POST   /v1/org/clients/:personId/documents                  добавить снимок
//   POST   /v1/org/clients/:personId/documents/:documentId/view полный снимок с водяным знаком — в журнал
//   DELETE /v1/org/clients/:personId/documents/:documentId      убрать снимок, байты стираются
// Всё — функциями базы 0045; байты шифрует и расшифровывает API (DocumentSealer).
// Полный снимок не получает постоянного адреса: только ответ на POST с входом,
// без кэша и без «скачать».

import { createHash, randomUUID } from "node:crypto";
import {
  clientDocumentsResponseSchema,
  clientDocumentUploadSchema,
  orgClientDocumentParamsSchema,
} from "@rasrochka/contracts";
import { CLIENTS } from "@rasrochka/rules";
import { formatDate, formatTime, t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import {
  DocumentImageError,
  type DocumentSealer,
  prepareDocument,
  watermark,
} from "../clients/documents";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
  503: errorResponseSchema,
} as const;

const personParams = z.object({ personId: z.uuid() });
const UPLOAD_MAX_BYTES = CLIENTS.documentUploadMaxMb * 1024 * 1024;

const documentNotFound = () =>
  new ApiError(404, "client.document_not_found", t.api.clients.documentNotFound);

function rethrow(error: unknown): never {
  switch (sqlState(error)) {
    case "42501":
      throw new ApiError(403, "org.read_only", t.api.clients.notAllowed);
    case "RSK01":
      throw new ApiError(404, "client.not_found", t.api.clients.notFound);
    case "RSK02":
      throw new ApiError(
        409,
        "client.document_limit",
        t.api.clients.documentLimit(CLIENTS.documentPhotosPerClient),
      );
    case "RS429":
      throw new ApiError(429, "client.document_view_limit", t.api.clients.documentViewLimit);
    case "22023":
      throw new ApiError(400, "client.document_not_image", t.api.clients.documentNotImage);
    default:
      throw error;
  }
}

interface ListRow extends Record<string, unknown> {
  id: string;
  preview_file: string;
  preview_key: string;
  preview_mime: string;
  created_at: Date | string;
}

export const clientDocumentRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  sealer: DocumentSealer | null;
}> = async (app, { authenticate, storage, sealer }) => {
  app.addHook("onRequest", authenticate);

  const needSealer = () => {
    if (sealer === null) {
      throw new ApiError(503, "client.vault_unavailable", t.api.clients.documentsUnavailable);
    }
    return sealer;
  };

  /** Превью data-адресом; не расшифровалось — без превью, а не ошибка всего блока. */
  function previewUrl(box: DocumentSealer, personId: string, r: ListRow, sealed: Buffer) {
    try {
      return `data:${r.preview_mime};base64,${box.open(personId, r.preview_file, sealed).toString("base64")}`;
    } catch (error) {
      app.log.error({ err: error, document: r.id }, "превью документа не расшифровалось");
      return null;
    }
  }

  /** Список для карточки: превью расшифровываются и уходят data-адресом (≤ 4 малых файла). */
  async function list(tx: DbTx, personId: string, box: DocumentSealer) {
    const { rows } = await tx.execute<ListRow>(
      sql`select * from public.org_client_documents(${personId}::uuid)`,
    );
    const items = [];
    for (const r of rows) {
      const sealed = await storage.get(r.preview_key);
      items.push({
        id: r.id,
        preview: sealed === null ? null : previewUrl(box, personId, r, sealed),
        createdAt: new Date(r.created_at).toISOString(),
      });
    }
    return { items };
  }

  app.get(
    "/org/clients/:personId/documents",
    {
      config: { action: "clients.documents" },
      schema: {
        operationId: "listClientDocuments",
        tags: ["clients"],
        summary: "Фото документов клиента: только размытые превью",
        security: BEARER,
        params: personParams,
        response: { 200: clientDocumentsResponseSchema, ...errors },
      },
    },
    async (request) => {
      const box = needSealer();
      return request.withRls((tx) => list(tx, request.params.personId, box)).catch(rethrow);
    },
  );

  app.post(
    "/org/clients/:personId/documents",
    {
      config: { action: "clients.edit" },
      bodyLimit: Math.ceil((UPLOAD_MAX_BYTES * 4) / 3) + 1024,
      schema: {
        operationId: "addClientDocument",
        tags: ["clients"],
        summary: "Добавить фото документа клиента (браузер уменьшает снимок)",
        security: BEARER,
        params: personParams,
        body: clientDocumentUploadSchema,
        response: { 201: clientDocumentsResponseSchema, ...errors },
      },
    },
    async (request, reply) => {
      const box = needSealer();
      const raw = Buffer.from(request.body.image, "base64");
      if (sniffImage(raw) === null) {
        throw new ApiError(400, "client.document_not_image", t.api.clients.documentNotImage);
      }
      if (raw.length > UPLOAD_MAX_BYTES) {
        throw new ApiError(
          400,
          "client.document_too_large",
          t.api.clients.documentTooLarge(CLIENTS.documentUploadMaxMb),
        );
      }
      const image = await prepareDocument(raw).catch((error: unknown) => {
        if (error instanceof DocumentImageError) {
          throw new ApiError(400, "client.document_not_image", t.api.clients.documentNotImage);
        }
        throw error;
      });
      const { personId } = request.params;
      const doc = randomUUID();
      const files = [
        { id: randomUUID(), plain: image.full },
        { id: randomUUID(), plain: image.preview },
      ].map((f) => ({ ...f, sealed: box.seal(personId, f.id, f.plain) }));
      const [full, preview] = files as [(typeof files)[number], (typeof files)[number]];
      const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
      const { orgId } = staffOf(authOf(request));
      const result = await request
        .withRls(async (tx) => {
          await tx.execute(
            sql`select public.org_client_document_add(${personId}::uuid, ${doc}::uuid,
                  ${full.id}::uuid, ${image.mime}, ${full.sealed.length}, ${sha(full.sealed)},
                  ${preview.id}::uuid, ${image.mime}, ${preview.sealed.length}, ${sha(preview.sealed)},
                  ${request.ip}::inet)`,
          );
          // Байты — последними: сбой записи откатывает и учёт (как фото товаров).
          // Ключ тот же, что записала функция базы: client-docs/<магазин>/<файл>.
          for (const f of files) await storage.put(`client-docs/${orgId}/${f.id}`, f.sealed);
          return list(tx, personId, box);
        })
        .catch(rethrow);
      reply.code(201);
      return result;
    },
  );

  app.post(
    "/org/clients/:personId/documents/:documentId/view",
    {
      config: { action: "clients.passportReveal" },
      schema: {
        operationId: "viewClientDocument",
        tags: ["clients"],
        summary:
          "Фото документа целиком, с водяным знаком магазина — каждый просмотр записывается в журнал аудита",
        description:
          "Ответ — картинка WebP без кэша (cache-control: no-store), показывать на месте, не сохранять.",
        security: BEARER,
        params: orgClientDocumentParamsSchema,
        response: {
          200: z.any().meta({ description: "Картинка WebP с водяным знаком" }),
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const box = needSealer();
      const { personId, documentId } = request.params;
      const row = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{
            file_id: string;
            file_key: string;
            org_name: string;
          }>(
            sql`select * from public.org_client_document_view(${personId}::uuid,
                  ${documentId}::uuid, ${request.ip}::inet)`,
          );
          return rows[0];
        })
        .catch(rethrow);
      if (row === undefined) throw documentNotFound();
      const sealed = await storage.get(row.file_key);
      if (sealed === null) throw documentNotFound();
      const now = new Date();
      const stamped = await watermark(
        box.open(personId, row.file_id, sealed),
        t.clients.documents.watermark(row.org_name, `${formatDate(now)} ${formatTime(now)}`),
      );
      return reply
        .header("content-type", "image/webp")
        .header("cache-control", "no-store, private")
        .header("content-disposition", "inline")
        .header("x-content-type-options", "nosniff")
        .header("content-security-policy", "default-src 'none'; sandbox")
        .send(stamped);
    },
  );

  app.delete(
    "/org/clients/:personId/documents/:documentId",
    {
      config: { action: "clients.edit" },
      schema: {
        operationId: "deleteClientDocument",
        tags: ["clients"],
        summary: "Убрать фото документа клиента: байты стираются, в журнал — запись",
        security: BEARER,
        params: orgClientDocumentParamsSchema,
        response: { 200: clientDocumentsResponseSchema, ...errors },
      },
    },
    async (request) => {
      const box = needSealer();
      const { personId, documentId } = request.params;
      const { keys, result } = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ file_key: string; preview_key: string }>(
            sql`select * from public.org_client_document_delete(${personId}::uuid,
                  ${documentId}::uuid, ${request.ip}::inet)`,
          );
          const removed = rows[0];
          if (removed === undefined) throw documentNotFound();
          return {
            keys: [removed.file_key, removed.preview_key],
            result: await list(tx, personId, box),
          };
        })
        .catch(rethrow);
      // После фиксации: учёт уже говорит «удалено», байтов тоже не остаётся.
      // Сбой стирания не отменяет удаления (байты — шифртекст без учёта): в журнал сервера.
      for (const key of keys) {
        await storage
          .delete(key)
          .catch((error: unknown) =>
            request.log.error({ err: error, key }, "фото документа: байты не стёрлись"),
          );
      }
      return result;
    },
  );
};
