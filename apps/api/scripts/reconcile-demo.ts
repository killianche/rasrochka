// Разбор цикла 9, угол 1 «Деньги сходятся везде»: один договор глазами всех,
// кто на него смотрит. На свежем демо (после deploy/demo/reset.sh) оформляет в
// «Мебель Магас» договоры покупателю «buyer-two-stores» с неудобной ценой
// (99 999,99 ₽ на 7 месяцев) и проводит цепочку: взнос → два платежа вовремя →
// просрочка и частичный платёж → сторно ошибочного → отсрочка → «трудно
// платить» → простить часть → досрочно со скидкой → сторно после досрочки;
// второй договор — частичный и полный возврат; третий — отмена. После каждого
// шага снимает одни и те же числа: остаток, просрочка, ближайший платёж,
// оплачено, списано — из API покупателя, кабинета, админки, текста
// «Напомнить», PDF, базы и самих экранов (браузер, 390 px), и сверяет их.
//   cd apps/api && node_modules/.bin/tsx scripts/reconcile-demo.ts [папка]
// Меняет данные демо: запускать после reset.sh. Только синтетика.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { formatRub } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";

const ROOT = "/opt/rasrochka-demo";
const env = Object.fromEntries(
  readFileSync(`${ROOT}/env`, "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const API = `http://127.0.0.1:${env.PORT}/v1`;
const K = process.env.KABINET ?? "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const C = process.env.KLIENT ?? "https://rasrochka-klient.217-177-75-68.sslip.io";
const OUT = resolve(process.argv[2] ?? "../../docs/shots/phase-1/review-9");
const UI = process.env.UI !== "0";
mkdirSync(OUT, { recursive: true });

// biome-ignore lint/suspicious/noExplicitAny: ответы API и страницы браузера в разовом скрипте разбора
type Json = Record<string, any>;
// biome-ignore lint/suspicious/noExplicitAny: страница puppeteer без типов (пакет вне репозитория)
type Page = any;
const rub = (kop: number) => formatRub(BigInt(kop));

async function api(
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
  extra: Record<string, string> = {},
): Promise<{ status: number; json: Json; bytes?: Buffer }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("pdf"))
    return { status: res.status, json: {}, bytes: Buffer.from(await res.arrayBuffer()) };
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : {} };
}
async function ok(token: string | null, method: string, path: string, body?: unknown, extra = {}) {
  const r = await api(token, method, path, body, extra);
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
}
const idem = () => ({ "idempotency-key": randomUUID() });
const psql = (q: string) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "rasrochka-demo-pg",
      "psql",
      "-qAt",
      "-U",
      "postgres",
      "-d",
      "rasrochka",
      "-c",
      q,
    ],
    { encoding: "utf8" },
  ).trim();

async function demo(who: string): Promise<string> {
  const r = await ok(null, "POST", "/auth/demo-login", { who });
  return String(r.accessToken);
}

// ---------------------------------------------------------------- браузер

const require = createRequire(import.meta.url);
const puppeteer = UI
  ? require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core")
  : null;
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const browser = UI
  ? await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] })
  : null;
const consoleErrors: string[] = [];
async function tab(width: number) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("pageerror", (e: Error) => consoleErrors.push(e.message));
  p.on("console", (m: { type(): string; text(): string }) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  await p.setViewport(
    width === 390
      ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { width: 1440, height: 900, deviceScaleFactor: 1 },
  );
  return p;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function pageText(p: Page, url: string, waitFor: string, shot?: string): Promise<string> {
  await p.goto(url, { waitUntil: "networkidle0" });
  try {
    await p.waitForFunction(
      (s: string) => document.body.innerText.includes(s),
      { timeout: 20_000 },
      waitFor,
    );
  } catch {
    // нет нужного текста — сверка это покажет
  }
  await sleep(600);
  if (shot) {
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    const vp = p.viewport();
    await p.setViewport({ ...vp, height: Math.min(h + 40, 7000) });
    await p.screenshot({ path: `${OUT}/${shot}.png`, fullPage: true });
    await p.setViewport(vp);
  }
  return String(await p.evaluate(() => document.body.innerText));
}

// ---------------------------------------------------------------- снимок чисел

interface Numbers {
  remaining: number | null;
  overdue: number | null;
  nextDate: string | null;
  nextKop: number | null;
  paid: number | null;
  waived: number | null;
}
type Snapshot = Record<string, Numbers | string>;
const empty = (): Numbers => ({
  remaining: null,
  overdue: null,
  nextDate: null,
  nextKop: null,
  paid: null,
  waived: null,
});

const tokens = { owner: "", buyer: "", admin: "" };
let personId = "";
const steps: { step: string; contract: string; snap: Snapshot; ui: Json; notes: string[] }[] = [];
const notes: string[] = [];

async function pdfText(
  contractId: string,
  kinds: string[],
): Promise<{ kind: string; text: string } | null> {
  const card = await ok(tokens.owner, "GET", `/org/contracts/${contractId}`);
  const doc = [...card.documents].reverse().find((d: Json) => kinds.includes(d.kind));
  if (!doc) return null;
  const link = await api(tokens.owner, "GET", `/org/contracts/${contractId}/documents/${doc.id}`);
  let bytes = link.bytes;
  if (!bytes && link.json.url) {
    const url = String(link.json.url);
    const res = await fetch(
      url.startsWith("/")
        ? `http://127.0.0.1:${env.PORT}${url}`
        : url.replace(/^https?:\/\/[^/]+\/v1/, API),
    );
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (!bytes) return null;
  const file = `/tmp/c9/doc-${doc.id}.pdf`;
  writeFileSync(file, bytes);
  return {
    kind: doc.kind,
    text: execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" }),
  };
}

/** Деньги из текста: «85 714,28 ₽» → копейки (пробелы любые). */
function moneyIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d{1,3}(?:[\s  ]\d{3})*)(?:,(\d{2}))?[\s  ]*₽/g)) {
    out.push(Number((m[1] ?? "").replace(/\D/g, "")) * 100 + Number(m[2] ?? 0));
  }
  return out;
}

async function snapshot(contractId: string, number: string): Promise<Snapshot> {
  const s: Snapshot = {};
  // Кабинет: карточка
  const card = await ok(tokens.owner, "GET", `/org/contracts/${contractId}`);
  const open = card.schedule.filter((r: Json) => r.openKop > 0);
  const paidRows = card.schedule.reduce((a: number, r: Json) => a + r.paidKop, 0);
  const paidPayments = card.payments
    .filter((p: Json) => p.status === "confirmed")
    .reduce((a: number, p: Json) => a + p.amountKop, 0);
  s.card = {
    remaining: card.remainingKop,
    overdue: card.overdueKop,
    nextDate: open[0]?.dueDate ?? null,
    nextKop: open[0]?.openKop ?? null,
    paid: paidPayments,
    waived: card.schedule.reduce((a: number, r: Json) => a + r.waivedKop, 0),
  };
  s.cardRowsPaid = String(paidRows + card.downKop);
  s.cardStatus = card.status;
  s.cardTotal = String(card.totalKop);
  // Кабинет: список договоров
  const list = await ok(tokens.owner, "GET", `/org/contracts?q=${encodeURIComponent(number)}`);
  const row = list.items.find((x: Json) => x.id === contractId);
  s.list = row
    ? {
        ...empty(),
        remaining: row.remainingKop,
        overdue: row.overdueKop,
        nextDate: row.nextDueDate,
        nextKop: row.nextDueKop,
      }
    : "нет в списке";
  // Кабинет: «Сегодня» (просрочка / сегодня)
  const today = await ok(tokens.owner, "GET", "/org/today");
  const tr = [...today.overdue, ...today.dueToday].find((x: Json) => x.contractId === contractId);
  s.today = tr
    ? {
        ...empty(),
        remaining: tr.remainingKop,
        overdue: tr.overdueKop,
        nextDate: tr.dueDate,
        nextKop: tr.dueKop,
      }
    : "нет строки (не просрочен и не сегодня)";
  // Текст «Напомнить»
  const rem = await api(tokens.owner, "GET", `/org/contracts/${contractId}/reminder`);
  if (rem.status === 200) {
    const sums = moneyIn(rem.json.text);
    s.reminder = {
      ...empty(),
      overdue: card.overdueKop > 0 ? (sums[0] ?? null) : null,
      nextKop: card.overdueKop > 0 ? null : (sums[0] ?? null),
    };
    s.reminderText = String(rem.json.text);
  } else s.reminder = `ответ ${rem.status}`;
  // Покупатель: «Рассрочки», договор, платежи
  const mine = await ok(tokens.buyer, "GET", "/me/contracts");
  const br = mine.contracts.find((x: Json) => x.id === contractId);
  s.buyerList = br
    ? {
        remaining: br.remainingKop,
        overdue: br.overdueKop,
        nextDate: br.nextDueDate,
        nextKop: br.nextDueKop,
        paid: br.paidKop,
        waived: null,
      }
    : "нет в списке";
  s.buyerSummary = JSON.stringify(mine.summary);
  const bc = await api(tokens.buyer, "GET", `/me/contracts/${contractId}`);
  if (bc.status === 200) {
    const b = bc.json;
    s.buyerCard = {
      remaining: b.remainingKop,
      overdue: b.overdueKop,
      nextDate: b.nextDueDate,
      nextKop: b.nextDueKop,
      paid: b.paidKop,
      waived: b.schedule.reduce((a: number, r: Json) => a + r.waivedKop, 0),
    };
    s.buyerInstallmentsTotal = String(b.installmentsTotalKop);
    s.buyerPricesTotal = String(b.prices.totalPriceKop);
  } else s.buyerCard = `ответ ${bc.status}`;
  const pays = await ok(tokens.buyer, "GET", "/me/payments");
  const due = pays.due.filter((d: Json) => d.contractId === contractId);
  s.buyerPayments = {
    ...empty(),
    nextDate: due[0]?.dueDate ?? null,
    nextKop: due[0]?.amountKop ?? null,
    paid: pays.history
      .filter((h: Json) => h.contractId === contractId && h.status === "confirmed")
      .reduce((a: number, h: Json) => a + h.amountKop, 0),
  };
  // Админка «Люди»
  const person = await ok(tokens.admin, "GET", `/admin/people/${personId}`);
  const pc = person.contracts.find((x: Json) => x.id === contractId);
  s.admin = pc
    ? { ...empty(), remaining: pc.remainingKop, overdue: pc.overdueKop }
    : "нет в карточке";
  // База
  const db = psql(`select c.remaining_total, c.status,
      (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0) from installments i where i.contract_id = c.id and i.is_active),
      (select coalesce(sum(i.waived_amount), 0) from installments i where i.contract_id = c.id and i.is_active),
      (select coalesce(sum(p.amount), 0) from payments p where p.contract_id = c.id and p.status = 'confirmed'),
      (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0) from installments i where i.contract_id = c.id and i.is_active and i.status = 'overdue'),
      c.total_price
    from contracts c where c.id = '${contractId}'`).split("|");
  s.db = {
    ...empty(),
    remaining: Number(db[0]),
    paid: Number(db[4]),
    waived: Number(db[3]),
    overdue: Number(db[5]),
  };
  s.dbRowsOpen = String(db[2]);
  s.dbStatus = String(db[1]);
  // PDF: последний лист графика или договор
  const pdf = await pdfText(contractId, ["schedule_pdf", "contract_pdf"]);
  if (pdf) {
    s.pdfKind = pdf.kind;
    const sums = moneyIn(pdf.text);
    const remaining = card.remainingKop;
    s.pdf = { ...empty(), remaining: sums.includes(remaining) ? remaining : -1 };
    writeFileSync(`/tmp/c9/pdf-${number}-${steps.length}.txt`, pdf.text);
  }
  // Инвариант: цена − списано = оплачено + остаток (взнос — в оплаченном).
  const inv = card.totalKop - (s.card as Numbers).waived! - paidPayments - card.remainingKop;
  s.invariant = inv === 0 ? "сходится" : `расхождение ${inv} коп.`;
  return s;
}

async function uiCheck(contractId: string, step: string, shots: boolean): Promise<Json> {
  if (!UI) return {};
  const card = await ok(tokens.owner, "GET", `/org/contracts/${contractId}`);
  const want = {
    remaining: rub(card.remainingKop),
    overdue: card.overdueKop > 0 ? rub(card.overdueKop) : null,
  };
  const has = (text: string) => ({
    remaining: text.includes(want.remaining),
    overdue: want.overdue === null ? null : text.includes(want.overdue),
  });
  const out: Json = {};
  const slug = step.split(".")[0] ?? step;
  const pages: [string, Page, string, string][] = [
    ["клиент: главная", ui.client, `${C}/`, "Рассрочки"],
    ["клиент: договор", ui.client, `${C}/contract/${contractId}`, "Осталось"],
    ["кабинет: карточка", ui.owner, `${K}/contracts/${contractId}`, card.number],
    ["кабинет: список", ui.owner, `${K}/contracts?q=${card.number}`, card.number],
    ["админка: человек", ui.admin, `${K}/admin/people/${personId}`, card.number],
  ];
  for (const [name, p, url, wait] of pages) {
    const text = await pageText(
      p,
      url,
      wait,
      shots ? `review9-recon-${slug}-${name.replace(/[^a-zа-яё]+/gi, "-")}` : undefined,
    );
    out[name] = has(text);
  }
  return out;
}

const ui: Json = {};

// ---------------------------------------------------------------- сценарий

async function main() {
  tokens.owner = await demo("owner-furniture");
  tokens.buyer = await demo("buyer-two-stores");
  tokens.admin = await demo("admin");
  if (UI) {
    ui.client = await tab(390);
    await ui.client.goto(`${C}/demo/buyer-two-stores`, { waitUntil: "networkidle0" });
    ui.owner = await tab(390);
    await ui.owner.goto(`${K}/demo/owner-furniture`, { waitUntil: "networkidle0" });
    ui.admin = await tab(1440);
    await ui.admin.goto(`${K}/demo/admin`, { waitUntil: "networkidle0" });
    await sleep(1500);
  }
  const clients = await ok(tokens.owner, "GET", "/org/clients?q=Котиев");
  const kotiev = clients.items.find((x: Json) => x.lastName === "Котиев");
  if (!kotiev) throw new Error("нет клиента Котиев в «Мебель Магас»");
  personId = kotiev.id;
  const tariff = await ok(tokens.owner, "POST", "/org/tariffs", {
    name: "Сверка 5 и 7 месяцев",
    terms: [5, 7],
    markup: { mode: "table", table: { "5": 1300, "7": 1900 } },
    priceMinKop: 100_000,
    priceMaxKop: 100_000_000,
    downMinBp: 1000,
    downMaxBp: 8000,
    paymentRoundKop: 100,
    graceDays: 3,
  });
  const today = businessToday();
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const firstDue = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;

  async function newContract(name: string, priceKop: number, term: number, downKop: number) {
    const draft = await ok(tokens.owner, "POST", "/org/contracts", {
      personId,
      tariffId: tariff.id,
      items: [{ name, qty: 1, unitPriceKop: priceKop }],
      termMonths: term,
      downKop,
      firstDueDate: firstDue,
      clauses: [],
    });
    const id = String(draft.id);
    await ok(tokens.owner, "POST", `/org/contracts/${id}/goods-inspected`);
    await ok(tokens.owner, "POST", `/org/contracts/${id}/sign/start`);
    const start = await ok(tokens.owner, "POST", `/org/contracts/${id}/confirm/start`);
    await ok(tokens.owner, "POST", `/org/contracts/${id}/confirm/verify`, {
      otpId: start.otpId,
      code: start.devCode,
    });
    await ok(
      tokens.owner,
      "POST",
      `/org/contracts/${id}/activate`,
      { downPaymentMethod: "cash" },
      idem(),
    );
    return { id, number: String(draft.number) };
  }
  async function step(label: string, c: { id: string; number: string }, shots = false) {
    const snap = await snapshot(c.id, c.number);
    const uiRes = await uiCheck(c.id, label, shots);
    steps.push({ step: label, contract: c.number, snap, ui: uiRes, notes: [...notes] });
    notes.length = 0;
    console.log("•", label, "—", snap.invariant);
  }
  const card = (id: string) => ok(tokens.owner, "GET", `/org/contracts/${id}`);
  const pay = (id: string, amountKop: number) =>
    ok(
      tokens.owner,
      "POST",
      `/org/contracts/${id}/payments`,
      { amountKop, method: "cash", confirmUnusual: true },
      idem(),
    );
  async function operation(id: string, path: string, body: Json) {
    const before = await card(id);
    const preview = await ok(tokens.owner, "POST", `/org/contracts/${id}/operations/preview`, body);
    notes.push(
      `предпросмотр: было ${rub(preview.before.remainingKop)}, станет ${rub(preview.after.remainingKop)}, долг меньше на ${rub(preview.debtDecreaseKop)}${preview.payKop === null ? "" : `, платит ${rub(preview.payKop)}`}`,
    );
    return ok(
      tokens.owner,
      "POST",
      `/org/contracts/${id}/${path}`,
      { ...body, expectedRemainingKop: before.remainingKop },
      idem(),
    );
  }

  // Договор A: 99 999,99 ₽, 7 месяцев, взнос 21 111,11 ₽.
  const A = await newContract("Диван угловой «Сверка»", 9_999_999, 7, 2_111_111);
  await step("1. взнос", A, true);
  let a = await card(A.id);
  await pay(A.id, a.schedule[0].amountKop);
  await step("2а. платёж 1 вовремя", A);
  a = await card(A.id);
  await pay(A.id, a.schedule[1].amountKop);
  await step("2б. платёж 2 вовремя", A);
  // «Прошло время»: третий платёж просрочен на 10 дней (только база демо, как сид).
  a = await card(A.id);
  const due3 = a.schedule[2].dueDate as string;
  const shift = -(Math.round((Date.parse(due3) - Date.parse(today)) / 86_400_000) + 10);
  // direct-write: демо — «прошло время», мимо заморозки графика; только база демо.
  psql(`begin; set local session_replication_role = replica;
    update installments set due_date = due_date + ${shift} where contract_id = '${A.id}';
    update contracts set first_due_date = first_due_date + ${shift} where id = '${A.id}'; commit;`);
  execFileSync(
    "bash",
    [
      "-c",
      `set -a; . ${ROOT}/env; . ${ROOT}/env.admin; set +a; cd ${ROOT}/current/apps/api && node_modules/.bin/tsx scripts/overdue-nightly.ts`,
    ],
    { stdio: "ignore" },
  );
  await step("3а. просрочка 10 дней", A, true);
  a = await card(A.id);
  const part = Math.floor(a.schedule[2].openKop / 2) + 1;
  await pay(A.id, part);
  await step("3б. частичный платёж", A, true);
  const wrong = await pay(A.id, 123_456);
  await step("4а. ошибочный платёж 1 234,56", A);
  await ok(
    tokens.owner,
    "POST",
    `/org/payments/${wrong.payment.id}/reverse`,
    { reason: "wrong_amount" },
    idem(),
  );
  await step("4б. сторно ошибочного", A, true);
  a = await card(A.id);
  const from = a.schedule.find((r: Json) => r.openKop > 0).seq;
  const nm = new Date(Date.parse(today) + 35 * 86_400_000).toISOString().slice(0, 10);
  await operation(A.id, "restructure", {
    kind: "restructure",
    fromSeq: from,
    payments: 6,
    firstDueDate: nm,
    reason: "hardship",
  });
  await step("5. отсрочка", A, true);
  await ok(
    tokens.buyer,
    "POST",
    `/me/contracts/${A.id}/hardship`,
    { reasonCode: "income", message: null },
    idem(),
  );
  await step("6. «трудно платить»", A);
  await operation(A.id, "forgive", { kind: "forgive", amountKop: 111_111, reason: "goodwill" });
  await step("7. простить 1 111,11", A, true);
  await operation(A.id, "early-payoff", {
    kind: "early_payoff",
    discountKop: 50_005,
    method: "cash",
    reason: "goodwill",
  });
  await step("8. досрочно со скидкой 500,05", A, true);
  a = await card(A.id);
  const lastPay = a.payments
    .filter((p: Json) => p.status === "confirmed" && p.kind === "regular")
    .at(-1);
  const rev = await api(
    tokens.owner,
    "POST",
    `/org/payments/${lastPay.id}/reverse`,
    { reason: "wrong_amount" },
    idem(),
  );
  notes.push(
    `сторно после досрочки: ответ ${rev.status} ${rev.json.code ?? ""} ${rev.json.message ?? ""}`,
  );
  await step("9. сторно после досрочки", A);

  // Договор B: возврат. 12 345,67 ₽ на 5 месяцев.
  const B = await newContract("Тумба «Сверка»", 1_234_567, 5, 300_001);
  await step("B1. взнос", B);
  const b = await card(B.id);
  await pay(B.id, b.schedule[0].amountKop);
  await step("B2. платёж 1", B);
  await operation(B.id, "return", {
    kind: "return_partial",
    amountKop: 100_001,
    reason: "partial_goods",
  });
  await step("B3. частичный возврат 1 000,01", B, true);
  await operation(B.id, "return", { kind: "return_full", reason: "defect" });
  await step("B4. полный возврат", B, true);

  // Договор C: отмена в срок.
  const Cc = await newContract("Стул «Сверка»", 555_555, 5, 111_111);
  await step("C1. взнос", Cc);
  await ok(tokens.owner, "POST", `/org/contracts/${Cc.id}/cancel`, {
    reason: "client_changed_mind",
  }).catch(async (e) => {
    notes.push(`отмена: ${String(e.message).slice(0, 200)}`);
  });
  await step("C2. отмена", Cc, true);

  // Касса за день = Σ принятых − Σ сторно (по базе за бизнес-день, этот магазин).
  const cash = await ok(tokens.owner, "GET", "/org/cash");
  const org = psql(`select org_id from contracts where id = '${A.id}'`);
  const dbCash = psql(`select
     coalesce(sum(amount) filter (where app_business_day(confirmed_at) = '${today}' and status in ('confirmed','reversed')), 0),
     coalesce(sum(amount) filter (where status = 'reversed' and app_business_day(reversed_at) = '${today}'), 0),
     coalesce(sum(amount) filter (where status = 'confirmed' and app_business_day(confirmed_at) = '${today}'), 0)
     from payments where org_id = '${org}'`).split("|");
  const cashFacts = {
    api: { totalKop: cash.totalKop, reversedKop: cash.reversedKop, count: cash.count },
    db: {
      receivedToday: Number(dbCash[0]),
      reversedToday: Number(dbCash[1]),
      confirmedStillToday: Number(dbCash[2]),
    },
  };
  writeFileSync(
    `${OUT}/reconcile.json`,
    JSON.stringify({ today, steps, cash: cashFacts, consoleErrors }, null, 1),
  );
  console.log("касса", JSON.stringify(cashFacts));
}

try {
  await main();
} finally {
  if (browser) await browser.close();
}
