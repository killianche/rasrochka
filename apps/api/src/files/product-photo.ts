// Сохранить фото товара: учёт в files и product_photos, байты — в хранилище.
// Один путь для фото из кабинета и с телефона по QR (D-059): те же RLS,
// предел 10 фото (триггер) и порядок (первое — главное).
import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DbTx } from "../db/client";
import { files, productPhotos, products } from "../db/schema";
import type { FileStorage } from "./storage";

export interface PhotoInput {
  orgId: string;
  userId: string;
  productId: string;
  image: Buffer;
  thumb: Buffer;
  imageType: string;
  thumbType: string;
}

/** id товара; null — товара нет в этом магазине. Вызывать в транзакции с RLS магазина. */
export async function storeProductPhoto(
  tx: DbTx,
  storage: FileStorage,
  input: PhotoInput,
): Promise<string | null> {
  // Замок на товар — до номера порядка: параллельные загрузки по очереди,
  // иначе две получили бы один sort (23505) вместо 201.
  const [product] = await tx
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, input.productId), eq(products.orgId, input.orgId)))
    .for("update");
  if (product === undefined) return null;
  const stored = [
    { id: randomUUID(), bytes: input.image, mime: input.imageType },
    { id: randomUUID(), bytes: input.thumb, mime: input.thumbType },
  ].map((f) => ({ ...f, key: `catalog/${input.orgId}/${f.id}` }));
  await tx.insert(files).values(
    stored.map((f) => ({
      id: f.id,
      bucket: "catalog",
      key: f.key,
      mime: f.mime,
      sizeBytes: BigInt(f.bytes.length),
      sha256: createHash("sha256").update(f.bytes).digest("hex"),
      visibility: "private" as const,
      ownerUserId: input.userId,
      orgId: input.orgId,
    })),
  );
  const [main, small] = stored as [(typeof stored)[number], (typeof stored)[number]];
  await tx.insert(productPhotos).values({
    productId: product.id,
    fileId: main.id,
    thumbFileId: small.id,
    sort: sql`(select coalesce(max(${productPhotos.sort}) + 1, 0) from ${productPhotos} where ${productPhotos.productId} = ${product.id})`,
  });
  // Байты — последними: сбой записи откатывает и учёт, «пустых» фото нет.
  for (const f of stored) await storage.put(f.key, f.bytes);
  return product.id;
}
