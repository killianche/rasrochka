// Хранилище байтов файлов (фото товаров и др.). Учёт — таблица files, байты —
// здесь. Интерфейс один: диск в разработке и тестах, S3-совместимое хранилище
// в проде — когда будет выбран прод (D-028). Ключ всегда наш (uuid), не ввод
// человека: пути вида «../» в него не попадают.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

export interface FileStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  /** null — файла нет. */
  get(key: string): Promise<Buffer | null>;
  /** Стереть байты (снимок документа клиента убрали). Нет файла — не ошибка. */
  delete(key: string): Promise<void>;
}

/** Только буквы, цифры, «-», «_», «/» и «.» внутри: ключ формируем сами. */
const SAFE_KEY = /^[a-z0-9][a-z0-9/_.-]*$/i;

export class DiskStorage implements FileStorage {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  private path(key: string): string {
    if (!SAFE_KEY.test(key) || key.includes(".."))
      throw new Error(`недопустимый ключ файла: ${key}`);
    const full = resolve(join(this.root, key));
    if (!full.startsWith(this.root + sep)) throw new Error(`ключ вне хранилища: ${key}`);
    return full;
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    const full = this.path(key);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, bytes);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.path(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }
}
