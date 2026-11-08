// Скользящее окно по адресу за минуту — для открытых маршрутов без входа
// («Снять телефоном», проверка справки «Долга нет»): перебор и поток запросов
// отсекаются до работы с базой. В памяти процесса: при перезапуске окно
// начинается заново — для защиты от перебора этого хватает (код справки —
// 80 бит, ссылка телефона — свой секрет), а базу лишний счёт не нагружает.

export class IpWindow {
  private hits = new Map<string, number[]>();

  constructor(private readonly perMinute: number) {}

  allow(ip: string, now = Date.now()): boolean {
    const recent = (this.hits.get(ip) ?? []).filter((t) => t > now - 60_000);
    recent.push(now);
    this.hits.set(ip, recent);
    if (this.hits.size > 10_000) {
      for (const [key, list] of this.hits) {
        if (list.every((t) => t <= now - 60_000)) this.hits.delete(key);
      }
    }
    return recent.length <= this.perMinute;
  }
}
