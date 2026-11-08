// Хранилище на телефоне для данных больше пары строк (цикл 13): кэш «Сегодня»
// и поиска, очередь отправки. Телефон — файлы в папке документов приложения
// (expo-file-system: переживают перезапуск, не уходят в общие файлы), веб-версия
// демо — localStorage (device-storage.web.ts). Токены — не здесь: secure-store.
import { File, Paths } from "expo-file-system";

export interface DeviceStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const fileOf = (key: string) => new File(Paths.document, `${key.replace(/[^\w.-]/g, "_")}.json`);

export const deviceStorage: DeviceStorage = {
  async get(key) {
    const file = fileOf(key);
    return file.exists ? file.text() : null;
  },
  async set(key, value) {
    const file = fileOf(key);
    if (!file.exists) file.create();
    file.write(value);
  },
  async remove(key) {
    const file = fileOf(key);
    if (file.exists) file.delete();
  },
};
