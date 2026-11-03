// Скачать фото по ссылке из файла магазина (research/05 §3.4) — безопасно:
// только http/https; адрес проверяется после разрешения имени и после каждой
// переадресации (не больше 3) — внутренние сети, localhost и служебные
// диапазоны запрещены (защита от запросов к нашей сети через сервер, SSRF);
// соединение идёт ровно на проверенный адрес (подмена DNS между проверкой и
// запросом не поможет); не больше 15 МБ и 15 секунд.
import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";

export const PHOTO_URL_MAX_BYTES = 15 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

export class PhotoFetchError extends Error {
  override name = "PhotoFetchError";
  /** Повторить позже имеет смысл (сеть, 5xx), а не «ссылка плохая». */
  constructor(
    message: string,
    readonly retry = false,
  ) {
    super(message);
  }
}

export interface PhotoFetcher {
  fetch(url: string): Promise<Buffer>;
}

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  // ::/96 — устаревшие IPv4-совместимые адреса ([::127.0.0.1]); в нём же :: и ::1.
  ["::", 96],
  ["fec0::", 10],
  ["64:ff9b:1::", 48],
  ["2001::", 32],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** Адрес в интернете, а не во внутренней или служебной сети. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 6) {
    // ::ffff:10.0.0.1 — адрес IPv4 в записи IPv6: проверяем как IPv4 (правило
    // ::ffff:0:0/96 в BlockList закрыло бы весь IPv4).
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped?.[1]) return !blocked.check(mapped[1], "ipv4");
    return !blocked.check(address, "ipv6");
  }
  return !blocked.check(address, "ipv4");
}

type Resolve = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export class SafePhotoFetcher implements PhotoFetcher {
  constructor(
    private readonly resolve: Resolve = (hostname) => dnsLookup(hostname, { all: true }),
    /** Только для тестов: разрешить локальный адрес тестового сервера. */
    private readonly allowAddress: (address: string) => boolean = isPublicAddress,
  ) {}

  async fetch(url: string): Promise<Buffer> {
    const deadline = AbortSignal.timeout(TIMEOUT_MS);
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const target = parseUrl(current);
      const address = await this.pick(target.hostname);
      const res = await request(target, address, deadline);
      if (res.status >= 300 && res.status < 400 && res.location) {
        current = new URL(res.location, target).href;
        continue;
      }
      if (res.status >= 500 || res.status === 429) {
        throw new PhotoFetchError(`Сайт с фото не ответил (${res.status})`, true);
      }
      if (res.status !== 200 || res.body === null) {
        throw new PhotoFetchError(
          res.status === 404
            ? "Фото по ссылке не найдено (404)"
            : `Сайт с фото отказал (${res.status})`,
        );
      }
      return res.body;
    }
    throw new PhotoFetchError("Слишком много переадресаций по ссылке");
  }

  private async pick(hostname: string): Promise<{ address: string; family: number }> {
    const host = hostname.replace(/^\[|\]$/g, "");
    let found: Array<{ address: string; family: number }>;
    if (isIP(host)) found = [{ address: host, family: isIP(host) }];
    else {
      try {
        found = await this.resolve(host);
      } catch {
        throw new PhotoFetchError("Сайт по ссылке не найден", true);
      }
    }
    // Любой внутренний адрес среди ответов — отказ: иначе подмена по кругу.
    if (found.length === 0 || found.some((a) => !this.allowAddress(a.address))) {
      throw new PhotoFetchError("Ссылка ведёт во внутреннюю сеть — такие адреса не открываем");
    }
    return found[0] as { address: string; family: number };
  }
}

function parseUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PhotoFetchError("Это не ссылка");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PhotoFetchError("Нужна ссылка вида https://…");
  }
  if (url.username || url.password)
    throw new PhotoFetchError("Ссылка с логином и паролем не подойдёт");
  // Только обычные порты сайтов: служебные порты чужих машин — не наше дело.
  if (url.port !== "" && url.port !== "80" && url.port !== "443") {
    throw new PhotoFetchError(
      "Ссылка с необычным портом не подойдёт — нужна обычная ссылка на сайт",
    );
  }
  return url;
}

interface RawResponse {
  status: number;
  location: string | null;
  body: Buffer | null;
}

function request(
  url: URL,
  pinned: { address: string; family: number },
  signal: AbortSignal,
): Promise<RawResponse> {
  const lib = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      {
        method: "GET",
        signal,
        headers: { "user-agent": "RasrochkaPhotoBot/1.0", accept: "image/*" },
        // Соединение — ровно на проверенный адрес; имя остаётся для Host и SNI.
        lookup: (_host, options, callback) => {
          if (typeof options === "object" && options.all) {
            callback(null, [{ address: pinned.address, family: pinned.family }]);
          } else callback(null, pinned.address, pinned.family);
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status !== 200) {
          res.resume();
          resolve({ status, location: res.headers.location ?? null, body: null });
          return;
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > PHOTO_URL_MAX_BYTES) {
          res.destroy();
          reject(new PhotoFetchError("Фото по ссылке больше 15 МБ"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > PHOTO_URL_MAX_BYTES) {
            res.destroy();
            reject(new PhotoFetchError("Фото по ссылке больше 15 МБ"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, location: null, body: Buffer.concat(chunks) }));
        res.on("error", () => reject(new PhotoFetchError("Связь с сайтом прервалась", true)));
      },
    );
    req.on("error", (error) => {
      if (signal.aborted) reject(new PhotoFetchError("Сайт с фото отвечает слишком долго", true));
      else
        reject(
          new PhotoFetchError(
            `Ссылка не открылась (${(error as NodeJS.ErrnoException).code ?? "сеть"})`,
            true,
          ),
        );
    });
    req.end();
  });
}
