// Ссылки /p/:товар и /s/:магазин (E3.10, D-126): страница с превью для
// Telegram, WhatsApp и MAX — OG-теги (название, цена и «от X ₽/мес»,
// магазин, фото) и кнопки «Открыть в приложении» / «Открыть в веб-версии».
// Без входа, вне /v1: Caddy на хосте приложения покупателя ведёт сюда /p/* и
// /s/*. Что видно — решают public_share_* в базе (то же, что лента
// покупателя); нет, скрыт, кривой код — одна и та же 404. Всё, что пришло из
// базы, экранируется; стили — токены, своих цветов нет.

import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { colors, depth, radius } from "@rasrochka/tokens";
import { sql } from "drizzle-orm";
import type { FastifyReply } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import type { SignedFileUrls } from "../files/signed-url";
import { parseShareCode, shareCode } from "../share/code";
import { type CatalogTariff, fromMonthly } from "../tariffs/from-payment";

const S = t.buyer.share;
// Тема «Небо» («Премиум», D-143): страница открывается вне приложения, тему человека не знаем.
const C = colors.nebo;
/** Схема приложения покупателя (apps/client/app.config.ts). */
const APP_SCHEME = "rasrochka-client";

interface DbShareProduct {
  id: string;
  title: string;
  priceKop: number | string;
  installmentsAllowed: boolean;
  photoFileId: string | null;
  tariffIds: string[];
  store: { id: string; name: string; logoFileId: string | null };
  tariffs: CatalogTariff[];
}

interface DbShareStore {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  productsCount: number | string;
  photoFileId: string | null;
  /** Логотип магазина (D-128) — главная картинка превью магазина. */
  logoFileId: string | null;
}

const ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
/** Текст в HTML — и в теле, и в атрибутах. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);

interface Page {
  title: string;
  description: string;
  url: string | null;
  image: string | null;
  /** Строки под заголовком (уже текст, не HTML). */
  lines: string[];
  appLink: string;
  webLink: string | null;
}

const STYLE = `
*{box-sizing:border-box}body{margin:0;background:${C.canvas};color:${C.ink};
font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:480px;margin:0 auto;padding:24px 16px}
.card{background:${C.surface};border-radius:${radius.lg}px;overflow:hidden;box-shadow:${depth.card.nebo}}
.card img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:${C.surface2}}
.body{padding:16px;display:flex;flex-direction:column;gap:8px}
h1{font-size:22px;line-height:1.25;margin:0}p{margin:0;color:${C.mute}}
.brand{color:${C.brand};font-weight:600;margin-bottom:16px}
a.btn{display:block;text-align:center;text-decoration:none;font-weight:600;
padding:14px;border-radius:${radius.full}px;margin-top:12px}
a.primary{background:${C.brand};color:${C.onBrand}}
a.soft{background:${C.brandSoft};color:${C.brandSoftInk}}`;

function render(p: Page): string {
  const og = [
    ["og:type", "website"],
    ["og:site_name", S.brand],
    ["og:title", p.title],
    ["og:description", p.description],
    ...(p.url ? [["og:url", p.url]] : []),
    ...(p.image ? [["og:image", p.image]] : []),
  ]
    .map(([k, v]) => `<meta property="${k}" content="${esc(v ?? "")}">`)
    .join("\n");
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${og}
<meta name="twitter:card" content="${p.image ? "summary_large_image" : "summary"}">
<style>${STYLE}</style></head>
<body><main>
<div class="brand">${esc(S.brand)}</div>
<div class="card">${p.image ? `<img src="${esc(p.image)}" alt="">` : ""}
<div class="body"><h1>${esc(p.title)}</h1>
${p.lines.map((l) => `<p>${esc(l)}</p>`).join("\n")}
</div></div>
<a class="btn primary" href="${esc(p.appLink)}">${esc(S.openApp)}</a>
${p.webLink ? `<a class="btn soft" href="${esc(p.webLink)}">${esc(S.openWeb)}</a>` : ""}
</main></body></html>`;
}

function notFoundPage(): string {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(S.notFoundTitle)}</title>
<style>${STYLE}</style></head>
<body><main>
<div class="brand">${esc(S.brand)}</div>
<div class="card"><div class="body"><h1>${esc(S.notFoundTitle)}</h1>
<p>${esc(S.notFoundText)}</p></div></div>
</main></body></html>`;
}

const NOT_FOUND = notFoundPage();

export const shareRoutes: FastifyPluginAsyncZod<{
  db: Db;
  urls: SignedFileUrls;
  /** CLIENT_APP_URL: адрес страницы, фото и веб-версии; нет — без них. */
  base: string | null;
  /** Витрина выключена в окружении (D-130) — страницы отвечают как «не найдено». */
  marketplace: boolean;
}> = async (app, { db, urls, base, marketplace }) => {
  const site = base === null ? null : base.replace(/\/+$/, "");
  const abs = (path: string) => (site === null ? null : `${site}${path}`);
  const imageOf = (fileId: string | null | undefined) => (fileId ? abs(urls.url(fileId)) : null);

  /** Чтение без пользователя: контекст system, данные отдают public_share_*. */
  const read = <T>(query: ReturnType<typeof sql>) =>
    withRlsContext(db, { userId: null, orgId: null, surface: "system" }, async (tx) => {
      const { rows } = await tx.execute<{ r: T | null }>(query);
      return rows[0]?.r ?? null;
    });

  /**
   * Страница — с заголовками HTML; ошибки сервера (общий JSON 500) остаются
   * JSON, поэтому заголовки ставит отправка страницы, а не хук на всё.
   */
  const sendHtml = (reply: FastifyReply, status: 200 | 404, html: string) =>
    reply
      .code(status)
      .header("content-type", "text/html; charset=utf-8")
      // Фото — свои (/v1/files), стиль — встроенный; скриптов нет вовсе.
      .header(
        "content-security-policy",
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      )
      .header("x-content-type-options", "nosniff")
      .header("x-robots-tag", "noindex")
      .header("referrer-policy", "no-referrer")
      .header("cache-control", status === 200 ? "public, max-age=300" : "no-store")
      .send(html);

  const params = { params: z.object({ code: z.string() }), hide: true };

  app.get("/p/:code", { schema: params }, async (request, reply) => {
    const id = marketplace ? parseShareCode(request.params.code) : null;
    const p =
      id === null
        ? null
        : await read<DbShareProduct>(sql`select public.public_share_product(${id}::uuid) as r`);
    if (p === null) return sendHtml(reply, 404, NOT_FOUND);
    const priceKop = Number(p.priceKop);
    const monthly = p.installmentsAllowed ? fromMonthly(p.tariffs, priceKop, p.tariffIds) : null;
    const price = formatRub(BigInt(priceKop));
    const monthlyText = monthly === null ? null : formatRub(BigInt(monthly.monthlyKop));
    return sendHtml(
      reply,
      200,
      render({
        title: p.title,
        description: S.productDescription(price, monthlyText, p.store.name),
        url: abs(`/p/${shareCode(p.id)}`),
        // Нет фото товара — логотип магазина (D-128).
        image: imageOf(p.photoFileId ?? p.store.logoFileId),
        lines: [
          monthlyText === null
            ? `${price} · ${S.cashOnly}`
            : `${price} · ${t.buyer.catalog.fromMonthly(monthlyText)}`,
          `${S.store}: ${p.store.name}`,
        ],
        appLink: `${APP_SCHEME}://product/${p.id}`,
        webLink: abs(`/product/${p.id}`),
      }),
    );
  });

  app.get("/s/:code", { schema: params }, async (request, reply) => {
    const id = marketplace ? parseShareCode(request.params.code) : null;
    const s =
      id === null
        ? null
        : await read<DbShareStore>(sql`select public.public_share_store(${id}::uuid) as r`);
    if (s === null) return sendHtml(reply, 404, NOT_FOUND);
    const description = S.storeDescription(Number(s.productsCount));
    return sendHtml(
      reply,
      200,
      render({
        title: s.name,
        description,
        url: abs(`/s/${shareCode(s.id)}`),
        // Логотип магазина (D-128), иначе фото самого нового товара.
        image: imageOf(s.logoFileId ?? s.photoFileId),
        lines: [
          description,
          ...(s.address ? [s.address] : []),
          ...(s.description ? [s.description] : []),
        ],
        appLink: `${APP_SCHEME}://store/${s.id}`,
        webLink: abs(`/store/${s.id}`),
      }),
    );
  });
};
