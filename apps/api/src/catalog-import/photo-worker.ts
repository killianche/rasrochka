// Фоновая загрузка фото по ссылкам из файла (research/05 §3.4). Задачи выдаёт
// claim_import_photos; каждое фото пишется в контексте магазина (RLS, предел
// 10 фото, только свои товары) от имени того, кто загружал файл. Сервер
// уменьшает снимок сам (браузера здесь нет): основное до 1600 px и малое
// 320 px для списка — как у фото, загруженных руками. Фото одного товара —
// по порядку (первое — главное), разные товары — параллельно.
import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import sharp from "sharp";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import { files, importPhotos, productPhotos, products } from "../db/schema";
import { sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { PhotoFetchError, type PhotoFetcher } from "./photo-fetch";

type Task = {
  /** bigint из базы приходит строкой. */
  id: string;
  import_id: string;
  org_id: string;
  user_id: string;
  product_id: string;
  url: string;
  sort: number;
};

const CLAIM = 10;
/** Товаров одновременно: sharp и разбор делят пул потоков с остальным API. */
const PARALLEL = 3;
sharp.concurrency(1);

/** Уменьшить снимок: основное 1600 px и малое 320 px, WebP. */
export async function resizeForCatalog(bytes: Buffer): Promise<{ main: Buffer; thumb: Buffer }> {
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" }).rotate();
    const fit = { fit: "inside", withoutEnlargement: true } as const;
    const [main, thumb] = await Promise.all([
      image.clone().resize(1600, 1600, fit).webp({ quality: 82 }).toBuffer(),
      image.clone().resize(320, 320, fit).webp({ quality: 78 }).toBuffer(),
    ]);
    return { main, thumb };
  } catch {
    throw new PhotoFetchError("Фото по ссылке не открылось: файл повреждён или слишком большой");
  }
}

export class PhotoImporter {
  private running: Promise<number> | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly deps: {
      db: Db;
      storage: FileStorage;
      fetcher: PhotoFetcher;
      logger: FastifyBaseLogger;
    },
  ) {}

  /** Проверять очередь раз в intervalMs (и сразу по kick). */
  start(intervalMs = 5000): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.kick(), intervalMs);
    this.timer.unref();
    this.kick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  kick(): void {
    void this.drain().catch((error: unknown) =>
      this.deps.logger.error({ err: error }, "фото по ссылкам: очередь"),
    );
  }

  /** Разобрать очередь до конца; сколько задач обработано. Для тестов — ждать. */
  drain(): Promise<number> {
    if (this.running) return this.running;
    this.running = (async () => {
      let total = 0;
      try {
        for (;;) {
          const { rows } = await this.deps.db.execute<Task>(
            sql`select * from public.claim_import_photos(${CLAIM})`,
          );
          if (rows.length === 0) return total;
          const byProduct = new Map<string, Task[]>();
          for (const task of rows) {
            byProduct.set(task.product_id, [...(byProduct.get(task.product_id) ?? []), task]);
          }
          const groups = [...byProduct.values()];
          await Promise.all(
            Array.from({ length: PARALLEL }, async () => {
              for (let tasks = groups.shift(); tasks; tasks = groups.shift()) {
                tasks.sort((a, b) => a.sort - b.sort || Number(a.id) - Number(b.id));
                for (const task of tasks) await this.process(task);
              }
            }),
          );
          total += rows.length;
        }
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private ctx(task: Task) {
    return { userId: task.user_id, orgId: task.org_id, surface: "business" as const };
  }

  private async finish(task: Task, status: "done" | "failed" | "skipped", error?: string) {
    await withRlsContext(this.deps.db, this.ctx(task), (tx) =>
      tx
        .update(importPhotos)
        .set({ status, error: error ?? null, updatedAt: sql`now()`, lockedAt: null })
        // Загрузку отменили, пока шло скачивание, — «пропущено» не перетираем.
        .where(and(eq(importPhotos.id, BigInt(task.id)), eq(importPhotos.status, "working"))),
    );
  }

  private async process(task: Task): Promise<void> {
    const { db, storage, fetcher } = this.deps;
    try {
      // Уже скачано по этой ссылке, товара нет или у него 10 фото — не качаем.
      const state = await withRlsContext(db, this.ctx(task), async (tx) => {
        const [product] = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.id, task.product_id), eq(products.orgId, task.org_id)));
        if (product === undefined) return "missing" as const;
        const [have] = await tx
          .execute<{ count: number; same: boolean }>(sql`
          select count(*)::int as count,
                 coalesce(bool_or(f.source_url = ${task.url}), false) as same
            from product_photos pp join files f on f.id = pp.file_id
           where pp.product_id = ${task.product_id}`)
          .then((r) => r.rows);
        if (have?.same) return "same" as const;
        if ((have?.count ?? 0) >= 10) return "full" as const;
        return "ok" as const;
      });
      if (state === "missing") return await this.finish(task, "skipped", "Товара больше нет");
      if (state === "same") return await this.finish(task, "done");
      if (state === "full") return await this.finish(task, "skipped", "У товара уже 10 фото");

      const bytes = await fetcher.fetch(task.url);
      if (sniffImage(bytes) === null) {
        throw new PhotoFetchError("По ссылке не фото. Подойдут JPEG, PNG или WebP");
      }
      const { main, thumb } = await resizeForCatalog(bytes);

      await withRlsContext(db, this.ctx(task), async (tx) => {
        const [product] = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, task.product_id))
          .for("update");
        // Задача всё ещё наша? Отмена загрузки ставит «пропущено» — тогда не пишем.
        const [mine] = await tx
          .update(importPhotos)
          .set({
            status: product ? "done" : "skipped",
            error: product ? null : "Товара больше нет",
            updatedAt: sql`now()`,
            lockedAt: null,
          })
          .where(and(eq(importPhotos.id, BigInt(task.id)), eq(importPhotos.status, "working")))
          .returning({ id: importPhotos.id });
        if (mine === undefined || product === undefined) return;
        const stored = [
          { id: randomUUID(), bytes: main, sourceUrl: task.url },
          { id: randomUUID(), bytes: thumb, sourceUrl: null },
        ].map((f) => ({ ...f, key: `catalog/${task.org_id}/${f.id}` }));
        await tx.insert(files).values(
          stored.map((f) => ({
            id: f.id,
            bucket: "catalog",
            key: f.key,
            mime: "image/webp",
            sizeBytes: BigInt(f.bytes.length),
            sha256: createHash("sha256").update(f.bytes).digest("hex"),
            visibility: "private" as const,
            ownerUserId: task.user_id,
            orgId: task.org_id,
            sourceUrl: f.sourceUrl,
          })),
        );
        await tx.insert(productPhotos).values({
          productId: task.product_id,
          fileId: (stored[0] as (typeof stored)[number]).id,
          thumbFileId: (stored[1] as (typeof stored)[number]).id,
          sort: sql`(select coalesce(max(${productPhotos.sort}) + 1, 0) from ${productPhotos} where ${productPhotos.productId} = ${task.product_id})`,
        });
        for (const f of stored) await storage.put(f.key, f.bytes);
      });
    } catch (error) {
      const known = error instanceof PhotoFetchError;
      const limit =
        (error as { code?: string; cause?: { code?: string } })?.cause?.code === "RS413";
      if (limit) return await this.finish(task, "skipped", "У товара уже 10 фото");
      if (!known) this.deps.logger.warn({ err: error, task: task.id }, "фото по ссылке");
      // Временный сбой (сеть, 5xx) — задача остаётся «в работе» и через 5 минут
      // выдаётся снова (claim_import_photos; после трёх попыток — «не удалось»).
      const message = known ? error.message : "Не получилось сохранить фото";
      if (known && error.retry) {
        await withRlsContext(db, this.ctx(task), (tx) =>
          tx
            .update(importPhotos)
            .set({ error: message, lockedAt: sql`now()`, updatedAt: sql`now()` })
            .where(and(eq(importPhotos.id, BigInt(task.id)), eq(importPhotos.status, "working"))),
        ).catch(() => undefined);
        return;
      }
      await this.finish(task, "failed", message).catch(() => undefined);
    }
  }
}
