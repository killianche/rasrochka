// Файлы по подписанной ссылке: GET /v1/files/:id?exp=…&sig=… — без входа,
// право на файл — подпись (SignedFileUrls). <img src> не шлёт заголовок входа,
// поэтому фото каталога в кабинете показываются так. Контекст RLS — system:
// таблицы files он не видит, байты находит функция file_for_download.

import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import type { SignedFileUrls } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError } from "../http/errors";

const notFound = () => new ApiError(404, "file.not_found", t.api.files.notFound);

export const fileRoutes: FastifyPluginAsyncZod<{
  db: Db;
  storage: FileStorage;
  urls: SignedFileUrls;
}> = async (app, { db, storage, urls }) => {
  app.get(
    "/files/:id",
    {
      schema: {
        operationId: "getFile",
        tags: ["files"],
        summary: "Файл по подписанной ссылке (ссылки отдаёт API вместе с товаром)",
        params: z.object({ id: z.uuid() }),
        querystring: z.object({ exp: z.coerce.number().int(), sig: z.string().min(1).max(100) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { exp, sig } = request.query;
      // Неверная и просроченная подпись — тот же ответ, что «файла нет».
      if (!urls.verify(id, exp, sig)) throw notFound();
      const { rows } = await withRlsContext(
        db,
        { userId: null, orgId: null, surface: "system" },
        (tx) =>
          tx.execute<{ bucket: string; key: string; mime: string }>(
            sql`select * from public.file_for_download(${id})`,
          ),
      );
      const meta = rows[0];
      if (meta === undefined) throw notFound();
      const bytes = await storage.get(meta.key);
      if (bytes === null) throw notFound();
      return (
        reply
          .header("content-type", meta.mime)
          .header("cache-control", "private, max-age=3600, immutable")
          .header("x-content-type-options", "nosniff")
          // Даже если под видом картинки окажется HTML — не исполнять.
          .header("content-security-policy", "default-src 'none'; sandbox")
          .send(bytes)
      );
    },
  );
};
