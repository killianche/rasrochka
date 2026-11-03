// Чтение ZIP в браузере по одному файлу (фото к товарам архивом, этап 3):
// оглавление архива — с конца файла, каждый снимок — отдельным куском
// (File.slice) и распаковкой только его. Архив на 2 ГБ не попадает в память
// целиком. Имена в архивах из Windows — в кодировке CP866, если архив не
// отметил UTF-8.
import { inflateSync } from "fflate";

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
  encrypted: boolean;
}

export class ZipError extends Error {
  override name = "ZipError";
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

async function view(file: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

function decodeName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder("utf-8").decode(bytes);
  try {
    // Строгий UTF-8 часто проходит и без флага (архиваторы macOS и Linux).
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("ibm866").decode(bytes);
  }
}

/**
 * Поле Info-ZIP «Unicode Path» (0x7075): архиваторы Windows кладут туда имя в
 * UTF-8 рядом с CP866 — надёжнее угадывания кодировки.
 */
function unicodePath(dir: DataView, start: number, length: number): string | null {
  for (let p = start; p + 4 <= start + length; ) {
    const id = dir.getUint16(p, true);
    const size = dir.getUint16(p + 2, true);
    if (id === 0x7075 && size > 5 && p + 4 + size <= dir.byteLength) {
      const bytes = new Uint8Array(dir.buffer, dir.byteOffset + p + 4 + 5, size - 5);
      return new TextDecoder("utf-8").decode(bytes);
    }
    p += 4 + size;
  }
  return null;
}

/** Снимок в архиве не больше — испорченное оглавление не запросит гигабайты памяти. */
export const ZIP_ENTRY_MAX = 50 * 1024 * 1024;

/** Оглавление архива. */
export async function zipEntries(file: Blob): Promise<ZipEntry[]> {
  const tailSize = Math.min(file.size, 0xffff + 22);
  const tail = await view(file, file.size - tailSize, file.size);
  let at = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) {
      at = i;
      break;
    }
  }
  if (at < 0) throw new ZipError("Это не архив ZIP или он повреждён");
  const count = tail.getUint16(at + 10, true);
  const size = tail.getUint32(at + 12, true);
  const offset = tail.getUint32(at + 16, true);
  if (offset === 0xffffffff || count === 0xffff) {
    throw new ZipError("Архив больше 4 ГБ. Разделите фото на несколько архивов");
  }
  const dir = await view(file, offset, offset + size);
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== CENTRAL) {
      throw new ZipError("Архив повреждён. Создайте его заново");
    }
    const flags = dir.getUint16(p + 8, true);
    const nameLength = dir.getUint16(p + 28, true);
    const extraLength = dir.getUint16(p + 30, true);
    const commentLength = dir.getUint16(p + 32, true);
    const nameBytes = new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLength);
    entries.push({
      name:
        unicodePath(dir, p + 46 + nameLength, extraLength) ??
        decodeName(nameBytes, (flags & 0x800) !== 0),
      method: dir.getUint16(p + 10, true),
      compressedSize: dir.getUint32(p + 20, true),
      size: dir.getUint32(p + 24, true),
      offset: dir.getUint32(p + 42, true),
      encrypted: (flags & 1) !== 0,
    });
    p += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Содержимое одного файла архива. */
export async function readZipEntry(file: Blob, entry: ZipEntry): Promise<Uint8Array> {
  if (entry.encrypted) throw new ZipError("Файл в архиве защищён паролем");
  if (entry.size > ZIP_ENTRY_MAX || entry.compressedSize > ZIP_ENTRY_MAX) {
    throw new ZipError("Фото в архиве больше 50 МБ — такое не загрузим");
  }
  const header = await view(file, entry.offset, entry.offset + 30);
  if (header.getUint32(0, true) !== LOCAL)
    throw new ZipError("Архив повреждён. Создайте его заново");
  const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = new Uint8Array(await file.slice(start, start + entry.compressedSize).arrayBuffer());
  if (entry.method === 0) return data;
  if (entry.method === 8) return inflateSync(data, { out: new Uint8Array(entry.size) });
  throw new ZipError("Архив сжат способом, который мы не читаем. Сохраните его как обычный ZIP");
}
