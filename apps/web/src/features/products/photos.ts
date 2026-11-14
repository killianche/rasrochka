// Фото товара уменьшаются в браузере до отправки (план каталога, этап 2):
// основное — до 1600 px по длинной стороне, малое для списка — до 320 px.
// Так загрузка быстрая и на медленном интернете, а сервер не перекодирует.
import { CLIENTS, STORE_LOGO } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";

export interface ResizedPhoto {
  /** Base64 без «data:…,». */
  image: string;
  thumb: string;
}

export class PhotoError extends Error {
  override name = "PhotoError";
}

const MAX_SIDE = 1600;
const THUMB_SIDE = 320;

async function encode(
  bitmap: ImageBitmap,
  side: number,
  quality: number,
  square = false,
): Promise<string> {
  // Квадрат (логотип, D-128) — середина по короткой стороне.
  const crop = Math.min(bitmap.width, bitmap.height);
  const sx = square ? Math.floor((bitmap.width - crop) / 2) : 0;
  const sy = square ? Math.floor((bitmap.height - crop) / 2) : 0;
  const sw = square ? crop : bitmap.width;
  const sh = square ? crop : bitmap.height;
  const scale = Math.min(1, side / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const context = canvas.getContext("2d");
  if (context === null) throw new PhotoError(t.photos.errors.browser);
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    // WebP меньше; браузер без WebP вернёт PNG — тогда JPEG.
    canvas.toBlob((b) => resolve(b), "image/webp", quality),
  );
  const usable =
    blob?.type === "image/webp"
      ? blob
      : await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/jpeg", quality),
        );
  if (usable === null) throw new PhotoError(t.photos.errors.browser);
  const bytes = new Uint8Array(await usable.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function openBitmap(file: File): Promise<ImageBitmap> {
  if (!file.type.startsWith("image/")) {
    throw new PhotoError(t.photos.errors.notImage);
  }
  try {
    return await createImageBitmap(file);
  } catch {
    throw new PhotoError(t.photos.errors.cannotOpen);
  }
}

/** Снимок документа клиента (E1.3б): одно фото до CLIENTS.documentMaxSide, base64. */
export async function resizeDocument(file: File): Promise<string> {
  const bitmap = await openBitmap(file);
  try {
    return await encode(bitmap, CLIENTS.documentMaxSide, 0.9);
  } finally {
    bitmap.close();
  }
}

/** Файл с компьютера → уменьшенные основное и малое фото. */
export async function resizePhoto(file: File): Promise<ResizedPhoto> {
  const bitmap = await openBitmap(file);
  try {
    return {
      image: await encode(bitmap, MAX_SIDE, 0.85),
      thumb: await encode(bitmap, THUMB_SIDE, 0.8),
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Логотип магазина (E3.1, D-128): середина картинки квадратом, до
 * STORE_LOGO.side. Слишком маленький — ошибка здесь же, до отправки.
 */
export async function resizeLogo(file: File): Promise<string> {
  const bitmap = await openBitmap(file);
  try {
    if (Math.min(bitmap.width, bitmap.height) < STORE_LOGO.minSide) {
      throw new PhotoError(t.api.logo.side(STORE_LOGO.minSide, STORE_LOGO.maxSide));
    }
    return await encode(bitmap, STORE_LOGO.side, 0.9, true);
  } finally {
    bitmap.close();
  }
}
