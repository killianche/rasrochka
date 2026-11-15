// PDF договора и графика (E1.4в): на сервере, без браузера — pdfkit (MIT, без
// сетевых вызовов). Шрифт — Inter TTF из @expo-google-fonts/inter (OFL): в
// одном файле кириллица, латиница и «₽» (у @fontsource Inter порезан на файлы
// по алфавитам, PDF нужен один). Все слова — t.contracts.pdf (D-073).

import { createRequire } from "node:module";
import { formatRub } from "@rasrochka/core";
import { type ContractClause, isForbiddenGoods, type ScheduleKind } from "@rasrochka/rules";
import { formatDate, type LegalDoc, t } from "@rasrochka/texts";
import PDFDocument from "pdfkit";

const require = createRequire(import.meta.url);
const FONT_REGULAR = require.resolve("@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf");
const FONT_BOLD = require.resolve("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf");

export interface ContractPdfInput {
  number: string;
  /** Бизнес-дата договора YYYY-MM-DD. */
  date: string;
  seller: { name: string; inn: string | null; address: string | null; phone: string | null };
  buyer: { name: string; birthDate: string | null; passport: string | null; phone: string | null };
  items: {
    name: string;
    serial: string | null;
    qty: number;
    unitPriceKop: bigint;
    amountKop: bigint;
  }[];
  priceKop: bigint;
  downKop: bigint;
  markupKop: bigint;
  totalKop: bigint;
  remainingKop: bigint;
  /** «14,09%» — только профиль «ДУМ ЧР 2026» (04 §12.5); иначе null. */
  markupShare: string | null;
  schedule: { seq: number; dueDate: string; amountKop: bigint }[];
  /** Вид графика (D-139): строка «Остаток к оплате» пишется по нему. */
  scheduleKind: ScheduleKind;
  clauses: readonly ContractClause[];
  guarantors: { name: string; relation: string | null }[];
  /** Шафиитский профиль: строка «покупатель видел товар». */
  inspected: boolean;
  /**
   * Согласие на обработку данных (цикл 9, Л-1) — отдельной страницей (152-ФЗ
   * ст. 9 ч. 1 «отдельно от иных документов»), версия — в договоре.
   */
  consent: LegalDoc;
}

/** Строки страницы согласия: заголовок, версия, суть, разделы, подпись. */
function consentLines(doc: LegalDoc): string[] {
  return [
    doc.title,
    t.legal.versionLine(doc.version, formatDate(doc.date), doc.draft),
    doc.lead,
    ...doc.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
    t.legal.pdf.signature,
  ];
}

const MARGIN = 48;
const P = t.contracts.pdf;

/** Строка «Остаток к оплате: …» по виду графика (D-139). */
export function paymentsLine(input: Pick<ContractPdfInput, "schedule" | "scheduleKind">): string {
  const amounts = input.schedule.map((r) => r.amountKop);
  const n = amounts.length;
  const regular = amounts[0] ?? 0n;
  const last = amounts.at(-1) ?? 0n;
  if (input.scheduleKind === "custom") {
    const min = amounts.reduce((m, a) => (a < m ? a : m), regular);
    const max = amounts.reduce((m, a) => (a > m ? a : m), regular);
    return P.paymentsCustom(n, formatRub(min), formatRub(max));
  }
  const phrase = input.scheduleKind === "biweekly" ? P.paymentsBiweekly : P.payments;
  return phrase(n, formatRub(regular), formatRub(last));
}

/** Все строки договора по порядку — для проверки слов и для самого PDF. */
export function contractPdfLines(input: ContractPdfInput): string[] {
  return [
    P.title(input.number),
    P.date(formatDate(input.date)),
    P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
    P.buyerLine(
      input.buyer.name,
      input.buyer.birthDate ? formatDate(input.buyer.birthDate) : null,
      input.buyer.passport,
      input.buyer.phone,
    ),
    ...input.items.flatMap((i) => [i.name, ...(i.serial ? [P.serial(i.serial)] : [])]),
    ...Object.values(P.priceRows),
    ...(input.markupShare ? [P.markupShare(input.markupShare)] : []),
    paymentsLine(input),
    ...P.terms,
    ...(input.inspected ? [P.inspected] : []),
    ...(input.clauses.length === 0
      ? [P.clausesNone]
      : input.clauses.flatMap((c) => [t.contracts.clauses[c].title, t.contracts.clauses[c].text])),
    ...(input.guarantors.length === 0
      ? [P.guarantorsNone]
      : input.guarantors.map((g) => P.guarantorLine(g.name, g.relation))),
    P.confirmText(input.buyer.phone),
    ...consentLines(input.consent),
  ];
}

type Party = { name: string };

/**
 * Шаблон документа договора: A4, Inter, заголовок, абзацы, таблицы, подписи и
 * подвал «договор № · страница». Один на PDF договора и листы операций (E1.9):
 * тот же вид бумаги у договора, нового графика и акта возврата.
 */
function template(title: string, footerNumber: string, footer = P.footer(footerNumber)) {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGIN, bottom: MARGIN + 16, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: { Title: title, Producer: "Rassrochka", Creator: "Rassrochka" },
  });
  doc.registerFont("regular", FONT_REGULAR);
  doc.registerFont("bold", FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const width = doc.page.width - MARGIN * 2;
  const left = MARGIN;
  const h = (text: string) => {
    doc.moveDown(0.6).font("bold").fontSize(11).text(text, left, undefined, { width });
    doc.moveDown(0.2).font("regular").fontSize(10);
  };
  const para = (text: string, opts: PDFKit.Mixins.TextOptions = {}) =>
    doc
      .font("regular")
      .fontSize(10)
      .text(text, left, undefined, { width, ...opts });

  /** Таблица: доли ширины по столбцам, выравнивание, жирная последняя строка по желанию. */
  const table = (
    head: readonly string[],
    rows: string[][],
    fractions: number[],
    align: ("left" | "right")[],
    boldLast = false,
  ) => {
    const cols = fractions.map((f) => f * width);
    const draw = (cells: readonly string[], bold: boolean) => {
      doc.font(bold ? "bold" : "regular").fontSize(9.5);
      const heights = cells.map((c, i) => doc.heightOfString(c, { width: (cols[i] ?? 0) - 6 }));
      const rowH = Math.max(...heights) + 6;
      if (doc.y + rowH > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const y = doc.y;
      let x = left;
      cells.forEach((c, i) => {
        doc.text(c, x + 3, y + 3, { width: (cols[i] ?? 0) - 6, align: align[i] ?? "left" });
        x += cols[i] ?? 0;
      });
      doc
        .moveTo(left, y + rowH)
        .lineTo(left + width, y + rowH)
        .lineWidth(0.5)
        .strokeColor("#999999")
        .stroke();
      doc.x = left;
      doc.y = y + rowH;
    };
    draw(head, true);
    for (const [i, r] of rows.entries()) draw(r, boldLast && i === rows.length - 1);
    doc.moveDown(0.4);
  };

  /** «Продавец: …», «Покупатель: …» — жирная подпись и текст в строку. */
  const party = (label: string, text: string) => {
    doc.font("bold").fontSize(10).text(`${label}: `, left, undefined, { width, continued: true });
    doc.font("regular").text(text);
    doc.moveDown(0.2);
  };

  /** Подписи — блоком, не разрывая страницу. */
  const signatures = (signers: readonly (readonly [string, string])[]) => {
    const blockH = 28 + signers.length * 40;
    if (doc.y + blockH > doc.page.height - doc.page.margins.bottom) doc.addPage();
    h(P.signatures);
    for (const [role, name] of signers) {
      const y = doc.y + 18;
      doc
        .font("regular")
        .fontSize(9.5)
        .text(`${role}: ${name}`, left, doc.y, { width: width * 0.5 });
      doc
        .moveTo(left + width * 0.55, y)
        .lineTo(left + width, y)
        .lineWidth(0.5)
        .strokeColor("#333333")
        .stroke();
      doc
        .fontSize(8)
        .fillColor("#666666")
        .text(P.signLine, left + width * 0.55, y + 3, { width: width * 0.45 });
      doc.fillColor("#000000");
      doc.x = left;
      doc.y = y + 18;
    }
  };

  const finish = () => {
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const y = doc.page.height - MARGIN;
      doc.page.margins.bottom = 0;
      doc
        .font("regular")
        .fontSize(8)
        .fillColor("#666666")
        .text(footer, left, y, { width: width / 2, lineBreak: false })
        .text(P.page(i - range.start + 1, range.count), left + width / 2, y, {
          width: width / 2,
          align: "right",
          lineBreak: false,
        });
    }
    doc.end();
    return done;
  };

  doc.font("bold").fontSize(14).text(title, left, MARGIN, { width });
  doc.moveDown(0.2);
  return { doc, h, para, table, party, signatures, finish };
}

/** PDF договора: товар, цена, график, условия, поручители, подписи. */
export async function renderContractPdf(input: ContractPdfInput): Promise<Buffer> {
  if (input.items.some((i) => isForbiddenGoods(i.name))) {
    throw new Error("в договоре товар, который нельзя продать в рассрочку");
  }
  const { doc, h, para, table, party, signatures, finish } = template(
    P.title(input.number),
    input.number,
  );
  const left = MARGIN;
  const width = doc.page.width - MARGIN * 2;
  para(P.date(formatDate(input.date)));

  doc.moveDown(0.6);
  party(
    P.seller,
    P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
  );
  party(
    P.buyer,
    P.buyerLine(
      input.buyer.name,
      input.buyer.birthDate ? formatDate(input.buyer.birthDate) : null,
      input.buyer.passport,
      input.buyer.phone,
    ),
  );
  h(P.goodsTitle);
  table(
    P.goodsHead,
    input.items.map((i) => [
      i.serial ? `${i.name}\n${P.serial(i.serial)}` : i.name,
      String(i.qty),
      formatRub(i.unitPriceKop),
      formatRub(i.amountKop),
    ]),
    [0.55, 0.11, 0.17, 0.17],
    ["left", "right", "right", "right"],
  );

  h(P.priceTitle);
  table(
    ["", ""],
    [
      [P.priceRows.price, formatRub(input.priceKop)],
      [P.priceRows.down, formatRub(input.downKop)],
      [P.priceRows.markup, formatRub(input.markupKop)],
      [P.priceRows.total, formatRub(input.totalKop)],
      [P.priceRows.remaining, formatRub(input.remainingKop)],
    ],
    [0.7, 0.3],
    ["left", "right"],
  );
  if (input.markupShare) para(P.markupShare(input.markupShare));
  para(paymentsLine(input));

  h(P.scheduleTitle);
  table(
    P.scheduleHead,
    [
      ...input.schedule.map((r) => [String(r.seq), formatDate(r.dueDate), formatRub(r.amountKop)]),
      ["", P.scheduleTotal, formatRub(input.schedule.reduce((s, r) => s + r.amountKop, 0n))],
    ],
    [0.12, 0.5, 0.38],
    ["left", "left", "right"],
    true,
  );

  h(P.termsTitle);
  for (const [i, line] of P.terms.entries()) para(`4.${i + 1}. ${line}`).moveDown(0.15);
  if (input.inspected) para(`4.${P.terms.length + 1}. ${P.inspected}`);

  h(P.clausesTitle);
  if (input.clauses.length === 0) para(P.clausesNone);
  for (const [i, key] of input.clauses.entries()) {
    const clause = t.contracts.clauses[key];
    doc
      .font("bold")
      .fontSize(10)
      .text(`5.${i + 1}. ${clause.title}. `, left, undefined, {
        width,
        continued: true,
      });
    doc.font("regular").text(clause.text);
    doc.moveDown(0.15);
  }

  h(P.guarantorsTitle);
  if (input.guarantors.length === 0) para(P.guarantorsNone);
  for (const g of input.guarantors) para(P.guarantorLine(g.name, g.relation)).moveDown(0.15);

  h(P.confirmTitle);
  para(P.confirmText(input.buyer.phone));

  signatures([
    [P.signSeller, input.seller.name],
    [P.signBuyer, input.buyer.name],
    ...input.guarantors.map((g) => [P.signGuarantor, g.name] as const),
  ]);

  // Согласие на обработку данных — отдельной страницей, той же подписью.
  doc.addPage();
  const c = input.consent;
  h(c.title);
  para(t.legal.versionLine(c.version, formatDate(c.date), c.draft));
  doc.moveDown(0.4);
  para(c.lead);
  for (const section of c.sections) {
    h(section.heading);
    for (const line of section.paragraphs) para(line).moveDown(0.15);
  }
  signatures([[t.legal.pdf.signature, input.buyer.name]]);
  return finish();
}

/** Лист операции (E1.9): новый график или акт возврата — тем же шаблоном. */
export interface OperationSheetInput {
  kind: "schedule_pdf" | "return_act";
  number: string;
  date: string;
  seller: { name: string; inn: string | null; address: string | null; phone: string | null };
  buyer: { name: string; phone: string | null };
  /** «Досрочное погашение», «Простить часть долга»… — t.operations.title. */
  operation: string;
  reason: string;
  /** Итог одной фразой: «Сумма долга не изменилась: …» / «Долг уменьшился на …». */
  verdict: string;
  before: string;
  after: string;
  /** Что стало с ценой одной фразой — operationNote; null — без строки. */
  note: string | null;
  /** Действующий график после операции; списанное — отдельной колонкой. */
  schedule: {
    seq: number;
    dueDate: string;
    amountKop: bigint;
    paidKop: bigint;
    waivedKop: bigint;
  }[];
  refundKop: bigint | null;
  annulledKop: bigint | null;
  guarantors: Party[];
}

/**
 * Что стало с ценой — своё для каждой операции: прощение и уменьшение цены
 * называют списанную сумму (ревью цикла 7: лист после прощения писал
 * «перенесены только даты»).
 */
export function operationNote(
  op: "forgive" | "return_partial" | "return_full" | "early_payoff",
  decreaseKop: bigint,
): string | null {
  const O = t.operations.pdf;
  switch (op) {
    case "forgive":
      return O.forgiven(formatRub(decreaseKop));
    case "return_partial":
      return O.priceReduced(formatRub(decreaseKop));
    default:
      return null;
  }
}

/** Строки листа — для проверки слов (как contractPdfLines). */
export function operationSheetLines(input: OperationSheetInput): string[] {
  const O = t.operations.pdf;
  return [
    input.kind === "return_act" ? O.returnTitle(input.number) : O.scheduleTitle(input.number),
    P.date(formatDate(input.date)),
    input.operation,
    O.reason(input.reason),
    input.verdict,
    O.before(input.before),
    O.after(input.after),
    ...(input.note === null ? [] : [input.note]),
    ...(input.refundKop === null ? [] : [O.refund(formatRub(input.refundKop))]),
    ...(input.annulledKop === null ? [] : [O.annulled(formatRub(input.annulledKop))]),
    ...(input.guarantors.length > 0 ? [O.guarantor] : []),
  ];
}

export async function renderOperationSheet(input: OperationSheetInput): Promise<Buffer> {
  const O = t.operations.pdf;
  const title =
    input.kind === "return_act" ? O.returnTitle(input.number) : O.scheduleTitle(input.number);
  const { h, para, table, party, signatures, finish } = template(title, input.number);
  para(P.date(formatDate(input.date)));
  party(
    P.seller,
    P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
  );
  party(P.buyer, [input.buyer.name, input.buyer.phone].filter(Boolean).join(", "));

  h(O.what);
  para(input.operation);
  para(O.reason(input.reason));
  para(O.before(input.before));
  para(O.after(input.after));
  h(input.verdict);
  if (input.note !== null) para(input.note);
  if (input.annulledKop !== null) para(O.annulled(formatRub(input.annulledKop)));
  if (input.refundKop !== null) para(O.refund(formatRub(input.refundKop)));

  if (input.schedule.length > 0) {
    h(O.newSchedule);
    table(
      O.head,
      [
        ...input.schedule.map((r) => [
          String(r.seq),
          formatDate(r.dueDate),
          formatRub(r.amountKop),
          r.paidKop > 0n ? formatRub(r.paidKop) : "",
          r.waivedKop > 0n ? formatRub(r.waivedKop) : "",
        ]),
        ["", O.total, formatRub(input.schedule.reduce((s, r) => s + r.amountKop, 0n)), "", ""],
        [
          "",
          O.left,
          formatRub(input.schedule.reduce((s, r) => s + r.amountKop - r.paidKop - r.waivedKop, 0n)),
          "",
          "",
        ],
      ],
      [0.08, 0.32, 0.2, 0.2, 0.2],
      ["left", "left", "right", "right", "right"],
      true,
    );
  }
  if (input.guarantors.length > 0) para(O.guarantor);
  signatures([
    [P.signSeller, input.seller.name],
    [P.signBuyer, input.buyer.name],
    ...input.guarantors.map((g) => [P.signGuarantor, g.name] as const),
  ]);
  return finish();
}

/** Справка «Долга нет» (цикл 11, Д-8): по закрытому договору, с кодом проверки. */
export interface PayoffCertificateInput {
  /** Номер справки — номер договора с «С». */
  number: string;
  contractNumber: string;
  /** Бизнес-даты YYYY-MM-DD. */
  issuedOn: string;
  signedOn: string;
  closedOn: string;
  lastPaidOn: string | null;
  seller: { name: string; inn: string | null; address: string | null; phone: string | null };
  buyerName: string;
  items: { name: string; qty: number; amountKop: bigint }[];
  totalKop: bigint;
  paidKop: bigint;
  waivedKop: bigint;
  /** «7K2M-9QXA-P4TD-H3WN». */
  verifyCode: string;
  /** Адрес страницы проверки; нет — строка «проверяется по коду». */
  checkUrl: string | null;
}

/** Все строки справки по порядку — для проверки слов и для самого PDF. */
export function payoffCertificateLines(input: PayoffCertificateInput): string[] {
  const S = t.contracts.payoff.pdf;
  return [
    S.title(input.number),
    S.issued(formatDate(input.issuedOn)),
    P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
    input.buyerName,
    S.contract(input.contractNumber, formatDate(input.signedOn)),
    ...input.items.map((i) => (i.qty > 1 ? `${i.name} × ${i.qty}` : i.name)),
    S.total,
    S.paid,
    ...(input.waivedKop > 0n ? [S.waived] : []),
    ...(input.lastPaidOn === null ? [] : [S.lastPayment]),
    S.closed,
    input.waivedKop > 0n ? S.verdictWaived : S.verdictFull,
    S.code(input.verifyCode),
    input.checkUrl === null ? S.checkNoUrl : S.checkAt(input.checkUrl),
    S.source,
  ];
}

export async function renderPayoffCertificate(input: PayoffCertificateInput): Promise<Buffer> {
  const S = t.contracts.payoff.pdf;
  const { doc, h, para, table, party, finish } = template(
    S.title(input.number),
    input.number,
    S.footer(input.number),
  );
  para(S.issued(formatDate(input.issuedOn)));
  party(
    S.seller,
    P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
  );
  party(S.buyer, input.buyerName);
  para(S.contract(input.contractNumber, formatDate(input.signedOn)));

  doc.moveDown(0.4);
  table(
    [S.goods, P.goodsHead[3] ?? ""],
    input.items.map((i) => [i.qty > 1 ? `${i.name} × ${i.qty}` : i.name, formatRub(i.amountKop)]),
    [0.75, 0.25],
    ["left", "right"],
  );
  party(S.total, formatRub(input.totalKop));
  party(S.paid, formatRub(input.paidKop));
  if (input.waivedKop > 0n) party(S.waived, formatRub(input.waivedKop));
  if (input.lastPaidOn !== null) party(S.lastPayment, formatDate(input.lastPaidOn));
  party(S.closed, formatDate(input.closedOn));
  h(input.waivedKop > 0n ? S.verdictWaived : S.verdictFull);
  para(S.code(input.verifyCode));
  para(input.checkUrl === null ? S.checkNoUrl : S.checkAt(input.checkUrl));
  para(S.source);
  return finish();
}
