// Фото документов клиента (E1.3б, D-049): обработка снимка и шифрование байтов.
//   * Загрузка: тип — по первым байтам (JPEG, PNG, WebP), снимок пересобирается
//     sharp (поворот по EXIF, затем EXIF и прочие метаданные не попадают в
//     выход), до CLIENTS.documentMaxSide по длинной стороне, WebP. Рядом —
//     малое превью, размытое так, что ни текста, ни лица не разобрать.
//   * Хранение: оба файла — шифртекст SecretBox с контекстом
//     «client-doc:<человек>:<файл>»: байты, переложенные к чужому клиенту или
//     под чужой файл, не расшифруются.
//   * Просмотр: на полный снимок ложится водяной знак — магазин, который
//     смотрит, и время, по диагонали, полупрозрачно; снимок без знака наружу не
//     уходит.
import { createRequire } from "node:module";
import { CLIENTS } from "@rasrochka/rules";
import sharp from "sharp";
import type { SecretBox } from "../crypto/secret-box";

const require = createRequire(import.meta.url);
const FONT = require.resolve("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf");

/** Предел входа в пикселях (как у фото по ссылкам): «бомба» из 1×1 млн не разожмётся. */
const INPUT_PIXELS = 40_000_000;
/** Превью: снимок сжимается до 16 px и растягивается обратно с размытием. */
const PREVIEW_SOURCE = 16;
const PREVIEW_SIDE = 160;
const PREVIEW_BLUR = 3;

export class DocumentImageError extends Error {
  override name = "DocumentImageError";
}

export interface PreparedDocument {
  full: Buffer;
  preview: Buffer;
  mime: "image/webp";
}

/** Снимок из запроса → полный (без метаданных) и размытое превью. Битый файл — DocumentImageError. */
export async function prepareDocument(bytes: Buffer): Promise<PreparedDocument> {
  try {
    const image = sharp(bytes, { limitInputPixels: INPUT_PIXELS, failOn: "error" }).rotate();
    const side = CLIENTS.documentMaxSide;
    const full = await image
      .clone()
      .resize(side, side, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    // Два отдельных прохода: в одном конвейере sharp работает только последний
    // resize, и сжатие до 16 px молча пропало бы — текст на превью читался бы.
    const tiny = await sharp(full)
      .resize(PREVIEW_SOURCE, PREVIEW_SOURCE, { fit: "inside" })
      .toBuffer();
    const preview = await sharp(tiny)
      .resize(PREVIEW_SIDE, PREVIEW_SIDE, { fit: "inside" })
      .blur(PREVIEW_BLUR)
      .webp({ quality: 50 })
      .toBuffer();
    return { full, preview, mime: "image/webp" };
  } catch {
    throw new DocumentImageError();
  }
}

const escapeMarkup = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Полупрозрачная строка текста (Pango, шрифт Inter из пакета — без шрифтов системы). */
function textLayer(text: string, color: "black" | "white", size: number): Promise<Buffer> {
  return sharp({
    text: {
      text: `<span foreground="${color}" alpha="45%">${escapeMarkup(text)}</span>`,
      font: `Inter SemiBold ${size}`,
      fontfile: FONT,
      rgba: true,
      dpi: 72,
    },
  })
    .png()
    .toBuffer();
}

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 } as const;

/**
 * Водяной знак по всему снимку: строка по диагонали, повтором. Тёмная тень и
 * светлый текст — знак виден и на светлом, и на тёмном документе.
 */
export async function watermark(full: Buffer, text: string): Promise<Buffer> {
  const { width = 1000, height = 1000 } = await sharp(full).metadata();
  const size = Math.max(10, Math.round(Math.min(width, height) / 40));
  const [dark, light] = await Promise.all([
    textLayer(text, "black", size),
    textLayer(text, "white", size),
  ]);
  const meta = await sharp(dark).metadata();
  const shift = Math.max(1, Math.round(size / 12));
  const pair = await sharp({
    create: {
      width: (meta.width ?? 1) + shift,
      height: (meta.height ?? 1) + shift,
      channels: 4,
      background: CLEAR,
    },
  })
    .composite([
      { input: dark, top: shift, left: shift },
      { input: light, top: 0, left: 0 },
    ])
    .png()
    .toBuffer();
  const rotated = await sharp(pair)
    .extend({ top: size * 2, bottom: size * 2, left: size, right: size, background: CLEAR })
    .rotate(-30, { background: CLEAR })
    .png()
    .toBuffer();
  // Плитка не больше снимка (иначе composite падает): маленький снимок, вытянутый
  // снимок или длинное имя магазина — знак уменьшается под снимок.
  const tile = await sharp(rotated)
    .resize(width, height, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return sharp(full)
    .composite([{ input: tile, tile: true, blend: "over" }])
    .webp({ quality: 82 })
    .toBuffer();
}

export const documentContext = (personId: string, fileId: string) =>
  `client-doc:${personId}:${fileId}`;

/** Шифрование байтов снимков: тот же ключ данных, что у паспорта (D-023). */
export class DocumentSealer {
  constructor(private readonly box: SecretBox) {}

  seal(personId: string, fileId: string, bytes: Buffer): Buffer {
    return this.box.seal(bytes, documentContext(personId, fileId));
  }

  open(personId: string, fileId: string, sealed: Buffer): Buffer {
    return this.box.open(sealed, documentContext(personId, fileId));
  }
}
