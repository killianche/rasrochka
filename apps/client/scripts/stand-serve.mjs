// Стенд приложения покупателя на этом сервере (снимки, сквозной сценарий):
// раздаёт веб-сборку (expo export), /v1/* — на API стенда, /demo/* —
// страница демо-входа (deploy/demo/client-demo), как Caddy на демо.
//   node apps/client/scripts/stand-serve.mjs <папка сборки> <порт> <адрес API>
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const [dir, port, api] = process.argv.slice(2);
const DEMO = fileURLToPath(new URL("../../../deploy/demo/client-demo", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

// Сжатие — как Caddy на демо (encode zstd gzip): замер скорости честный.
const send = (res, file, req) => {
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  const gzip =
    /\bgzip\b/.test(req.headers["accept-encoding"] ?? "") && /text|javascript|json|svg/.test(type);
  res.writeHead(200, { "content-type": type, ...(gzip ? { "content-encoding": "gzip" } : {}) });
  const stream = createReadStream(file);
  (gzip ? stream.pipe(createGzip()) : stream).pipe(res);
};

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://stand");
    if (url.pathname.startsWith("/v1/")) {
      const target = new URL(url.pathname + url.search, api);
      const proxied = http.request(
        target,
        { method: req.method, headers: { ...req.headers, host: target.host } },
        (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        },
      );
      proxied.on("error", () => {
        res.writeHead(502);
        res.end();
      });
      req.pipe(proxied);
      return;
    }
    if (url.pathname === "/demo/login.js") return send(res, join(DEMO, "login.js"), req);
    if (url.pathname.startsWith("/demo/")) return send(res, join(DEMO, "index.html"), req);
    const file = join(dir, url.pathname);
    if (existsSync(file) && statSync(file).isFile()) return send(res, file, req);
    send(res, join(dir, "index.html"), req);
  })
  .listen(Number(port), "127.0.0.1", () =>
    console.log(`приложение покупателя: http://127.0.0.1:${port}`),
  );
