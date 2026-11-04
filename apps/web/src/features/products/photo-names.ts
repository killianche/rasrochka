// Фото к товарам по именам файлов (research/05 §3.4): «SM-A556.jpg» —
// главное фото товара с артикулом SM-A556, «SM-A556_2.jpg» и «SM-A556-3.jpg» —
// следующие; или папка с именем-артикулом. Артикул сравниваем без учёта
// регистра — как сервер.
import { t } from "@rasrochka/texts";

export interface NamedPhoto {
  /** Путь внутри папки или архива: «Фото/SM-A556/1.jpg». */
  path: string;
}

export interface PhotoMatch<T extends NamedPhoto> {
  photo: T;
  sku: string;
  /** Порядок у товара: 1 — главное. */
  order: number;
}

const IMAGE = /\.(jpe?g|png|webp)$/i;
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\._)/i;

export const isPhotoName = (path: string) => IMAGE.test(path) && !JUNK.test(path);

/** Какими артикулами может быть файл — по порядку предпочтения. */
export function skuCandidates(path: string): Array<{ sku: string; order: number }> {
  const parts = path.split(/[\\/]/).filter((p) => p !== "");
  const file = parts[parts.length - 1] ?? "";
  const base = file.replace(/\.[^.]+$/, "").trim();
  const out: Array<{ sku: string; order: number }> = [];
  if (base !== "") out.push({ sku: base, order: 1 });
  const numbered = /^(.+?)[\s_-]+(\d{1,2})$/.exec(base);
  if (numbered?.[1]) out.push({ sku: numbered[1].trim(), order: Number(numbered[2]) });
  const folder = parts[parts.length - 2];
  if (folder) {
    const n = /(\d{1,2})$/.exec(base);
    out.push({ sku: folder.trim(), order: n ? Number(n[1]) : 1 });
  }
  return out;
}

/** Артикул длиннее не бывает (как на сервере) — «WhatsApp Image 2026-11-03 at …» не спрашиваем. */
const SKU_MAX = 40;

/**
 * Наш автоартикул — с русской «Т» («Т-000124»); в имени файла её часто пишут
 * латинской «T». Сравниваем обе.
 */
const autoSkuVariant = (sku: string) => sku.replace(/^T-(\d+)$/i, `${t.products.autoSkuPrefix}$1`);

/** Все артикулы, которые стоит спросить у сервера. */
export function lookupKeys(paths: string[]): string[] {
  const keys = new Set<string>();
  for (const path of paths) {
    for (const c of skuCandidates(path)) {
      if ([...c.sku].length > SKU_MAX) continue;
      keys.add(c.sku);
      keys.add(autoSkuVariant(c.sku));
    }
  }
  return [...keys];
}

/** Фото → товары: найденные (по порядку внутри товара) и ненайденные. */
export function matchPhotos<T extends NamedPhoto>(
  photos: T[],
  known: Map<string, { id: string; photos: number }>,
): { matched: Map<string, Array<PhotoMatch<T>>>; unmatched: T[] } {
  const matched = new Map<string, Array<PhotoMatch<T>>>();
  const unmatched: T[] = [];
  for (const photo of photos) {
    const key = (sku: string) =>
      known.has(sku.toLowerCase()) ? sku.toLowerCase() : autoSkuVariant(sku).toLowerCase();
    const hit = skuCandidates(photo.path).find((c) => known.has(key(c.sku)));
    if (!hit) {
      unmatched.push(photo);
      continue;
    }
    const product = known.get(key(hit.sku)) as { id: string };
    matched.set(product.id, [
      ...(matched.get(product.id) ?? []),
      { photo, sku: hit.sku, order: hit.order },
    ]);
  }
  for (const list of matched.values()) {
    list.sort((a, b) => a.order - b.order || a.photo.path.localeCompare(b.photo.path, "ru"));
  }
  return { matched, unmatched };
}
