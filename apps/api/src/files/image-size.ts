// Ширина и высота картинки по заголовку — без декодирования и без пакетов:
// логотипу магазина нужно проверить «квадрат и сторона в границах» (D-128).
// Тип уже определил sniffImage; здесь — только размер. Битый заголовок — null.

export interface ImageSize {
  width: number;
  height: number;
}

const ok = (width: number, height: number): ImageSize | null =>
  width > 0 && height > 0 ? { width, height } : null;

function pngSize(b: Buffer): ImageSize | null {
  if (b.length < 24 || b.toString("ascii", 12, 16) !== "IHDR") return null;
  return ok(b.readUInt32BE(16), b.readUInt32BE(20));
}

/** Маркеры начала кадра (SOF0…SOF15), кроме DHT (C4), JPG (C8) и DAC (CC). */
const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

function jpegSize(b: Buffer): ImageSize | null {
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1] as number;
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Маркеры без длины: TEM, RST0…RST7.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = b.readUInt16BE(i + 2);
    if (length < 2) return null;
    if (isSof(marker)) {
      if (i + 9 > b.length) return null;
      return ok(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
    }
    // Начало данных кадра без SOF перед ним — размера нет.
    if (marker === 0xda) return null;
    i += 2 + length;
  }
  return null;
}

function webpSize(b: Buffer): ImageSize | null {
  if (b.length < 30) return null;
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b.readUInt32LE(21);
    return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (chunk === "VP8X") return ok(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  return null;
}

/** Размер JPEG, PNG или WebP; другой формат или битый заголовок — null. */
export function imageSize(bytes: Buffer): ImageSize | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return jpegSize(bytes);
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return pngSize(bytes);
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return webpSize(bytes);
  }
  return null;
}
