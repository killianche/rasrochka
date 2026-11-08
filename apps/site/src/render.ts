// Страницы сайта (1.21) — HTML из каталога текстов (t.site, t.legal, t.account)
// и токенов (tokens.css + site.css). Своих слов, цветов и размеров здесь нет:
// поменяли текст в packages/texts — он меняется на сайте, в приложении и в
// кабинете сразу. Скрипт — только на странице удаления (вход и удаление тем же
// API, что приложение).
import { ACCOUNT_DELETION } from "@rasrochka/rules";
import { formatDate, type LegalDoc, t } from "@rasrochka/texts";
import { textField } from "./fields";

export interface SiteConfig {
  /** Демо: noindex и плашка «данные выдуманные». */
  demo: boolean;
  /** Приложение покупателя (веб) и кабинет магазина. */
  clientUrl: string;
  cabinetUrl: string;
}

export interface Page {
  /** Путь без хоста: «/», «/how/». */
  path: string;
  title: string;
  html: string;
}

const S = t.site;

export function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const NAV: { path: string; label: string }[] = [
  { path: "/how/", label: S.nav.how },
  { path: "/support/", label: S.nav.support },
];

function layout(
  config: SiteConfig,
  page: { path: string; title: string; body: string; script?: string; data?: unknown },
  css: string,
): string {
  const nav = NAV.map(
    (n) =>
      `<a href="${n.path}"${n.path === page.path ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`,
  ).join("");
  const title = page.path === "/" ? S.name : `${page.title} · ${S.name}`;
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="data:,">
<title>${esc(title)}</title>
<meta name="description" content="${esc(S.description)}">
${config.demo ? '<meta name="robots" content="noindex, nofollow">\n' : ""}<meta name="color-scheme" content="light dark">
<style>${css}</style>
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="/">${esc(S.name)}</a><nav class="menu" aria-label="${esc(S.nav.home)}">${nav}</nav></div></header>
<main><div class="wrap">${page.body}</div></main>
<footer class="bottom"><div class="wrap"><a href="/terms/">${esc(S.footer.terms)}</a><a href="/privacy/">${esc(S.footer.privacy)}</a><a href="/delete/">${esc(S.footer.deletion)}</a>${config.demo ? `<span>${esc(S.footer.demo)}</span>` : ""}</div></footer>
${page.data === undefined ? "" : `<script type="application/json" id="texts">${JSON.stringify(page.data).replace(/</g, "\\u003c")}</script>\n`}${page.script ? `<script type="module" src="${page.script}"></script>\n` : ""}</body>
</html>
`;
}

const paragraphs = (items: readonly string[]) => items.map((p) => `<p>${esc(p)}</p>`).join("");

function home(config: SiteConfig): string {
  const H = S.home;
  return `<h1>${esc(H.title)}</h1><p class="lead">${esc(H.lead)}</p>
<div class="two">
<section class="card" aria-labelledby="buyers"><h2 id="buyers">${esc(H.buyers.title)}</h2><p>${esc(H.buyers.text)}</p><a class="button" href="${esc(config.clientUrl)}">${esc(H.buyers.action)}</a></section>
<section class="card" aria-labelledby="stores"><h2 id="stores">${esc(H.stores.title)}</h2><p>${esc(H.stores.text)}</p><a class="button outline" href="${esc(config.cabinetUrl)}">${esc(H.stores.action)}</a></section>
</div>`;
}

function how(): string {
  const steps = S.how.steps
    .map((s) => `<li><div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></div></li>`)
    .join("");
  return `<h1>${esc(S.how.title)}</h1><ol class="steps">${steps}</ol>`;
}

function support(): string {
  const faq = S.support.faq
    .map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)
    .join("");
  return `<h1>${esc(S.support.title)}</h1><p class="lead">${esc(S.support.lead)}</p>
<h2>${esc(S.support.faqTitle)}</h2>${faq}
<h2>${esc(S.support.contactTitle)}</h2><p>${esc(S.support.contact)}</p>`;
}

/** Документ: заголовок, версия и дата («черновик, ждёт юриста»), разделы. */
export function legalBody(doc: LegalDoc): string {
  const sections = doc.sections
    .map((s) => `<h2>${esc(s.heading)}</h2>${paragraphs(s.paragraphs)}`)
    .join("");
  return `<h1>${esc(doc.title)}</h1><p class="version">${esc(
    t.legal.versionLine(doc.version, formatDate(doc.date), doc.draft),
  )}</p><p class="lead">${esc(doc.lead)}</p>${sections}`;
}

function deletion(): string {
  const A = t.account;
  const D = S.deletion;
  const erased = ACCOUNT_DELETION.erased.map((e) => `<li>${esc(A.erased[e])}</li>`).join("");
  const kept = [...ACCOUNT_DELETION.keptByStore.map((k) => A.kept[k]), A.keepYears]
    .map((k) => `<li>${esc(k)}</li>`)
    .join("");
  return `<h1>${esc(A.site.title)}</h1><p class="lead">${esc(A.site.lead)}</p>
<h2>${esc(A.erasedTitle)}</h2><ul class="list">${erased}</ul>
<h2>${esc(A.keptTitle)}</h2><ul class="list">${kept}</ul>
<p>${esc(A.again)}</p>
<noscript><p class="alert">${esc(D.noScript)}</p></noscript>
<form class="step" id="step-phone" hidden>
${textField({ id: "phone", name: "phone", label: A.site.phoneLabel, type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: D.phonePlaceholder })}
<button class="button" type="submit">${esc(A.site.sendLogin)}</button>
</form>
<form class="step" id="step-login" hidden>
<p id="login-sent" class="mute"></p>
${textField({ id: "login-code", name: "code", label: A.site.loginCodeLabel, inputMode: "numeric", autoComplete: "one-time-code" })}
<button class="button" type="submit">${esc(A.site.login)}</button>
</form>
<section class="step" id="step-info" hidden aria-live="polite">
<div id="debts"></div>
<button class="button outline" type="button" id="get-code">${esc(A.getCode)}</button>
</section>
<form class="step" id="step-code" hidden>
<p id="code-sent" class="mute"></p>
${textField({ id: "delete-code", name: "code", label: A.codeLabel, inputMode: "numeric", autoComplete: "one-time-code" })}
<button class="button" type="submit">${esc(A.confirm)}</button>
</form>
<section class="step" id="step-done" hidden aria-live="polite"><h2>${esc(A.doneTitle)}</h2><p>${esc(A.doneText)}</p></section>
<p class="alert" id="error" role="alert" hidden></p>
<p class="mute">${esc(A.site.inApp)}</p>`;
}

/** Слова для скрипта страницы удаления — из каталога, сам скрипт без текста. */
export function deletionTexts() {
  const A = t.account;
  return {
    codeSent: A.codeSent("{phone}"),
    callTo: A.callTo("{phone}"),
    debtTitle: A.debtTitle,
    debtLine: A.debtLine("{amount}", "{store}"),
    debtText: A.debtText,
    noDebt: A.noDebt,
    callNotYet: t.auth.call.notYet,
    debtUnknown: A.debtUnknown,
    blockedStaff: A.blockedStaff,
    failed: S.deletion.failed,
    // Связь (цикл 13): те же слова, что в приложениях (t.network); на повтор — тот же ключ.
    offline: t.account.offline,
    unknown: t.network.actionUnknown,
    devCode: t.auth.code.devCode,
  };
}

export function buildPages(config: SiteConfig, css: string): Page[] {
  const pages: { path: string; title: string; body: string; script?: string; data?: unknown }[] = [
    { path: "/", title: S.name, body: home(config) },
    { path: "/how/", title: S.how.title, body: how() },
    { path: "/support/", title: S.support.title, body: support() },
    { path: "/terms/", title: t.legal.terms.title, body: legalBody(t.legal.terms) },
    { path: "/privacy/", title: t.legal.privacy.title, body: legalBody(t.legal.privacy) },
    { path: "/consent/", title: t.legal.consent.title, body: legalBody(t.legal.consent) },
    {
      path: "/delete/",
      title: t.account.site.title,
      body: deletion(),
      script: "/delete.js",
      data: deletionTexts(),
    },
  ];
  return pages.map((p) => ({ path: p.path, title: p.title, html: layout(config, p, css) }));
}
