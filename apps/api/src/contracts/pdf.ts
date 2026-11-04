// PDF договора и графика (E1.4в): на сервере, без браузера — pdfkit (MIT, без
// сетевых вызовов). Шрифт — Inter TTF из @expo-google-fonts/inter (OFL): в
// одном файле кириллица, латиница и «₽» (у @fontsource Inter порезан на файлы
// по алфавитам, PDF нужен один). Все слова — t.contracts.pdf (D-073).

import { createRequire } from "node:module";
import { formatRub } from "@rasrochka/core";
import { type ContractClause, isForbiddenGoods } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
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
  clauses: readonly ContractClause[];
  guarantors: { name: string; relation: string | null }[];
  /** Шафиитский профиль: строка «покупатель видел товар». */
  inspected: boolean;
}

const MARGIN = 48;
const P = t.contracts.pdf;

/** Все строки договора по порядку — для проверки слов и для самого PDF. */
export function contractPdfLines(input: ContractPdfInput): string[] {
  const regular = input.schedule[0]?.amountKop ?? 0n;
  const last = input.schedule.at(-1)?.amountKop ?? 0n;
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
    P.payments(input.schedule.length, formatRub(regular), formatRub(last)),
    ...P.terms,
    ...(input.inspected ? [P.inspected] : []),
    ...(input.clauses.length === 0
      ? [P.clausesNone]
      : input.clauses.flatMap((c) => [t.contracts.clauses[c].title, t.contracts.clauses[c].text])),
    ...(input.guarantors.length === 0
      ? [P.guarantorsNone]
      : input.guarantors.map((g) => P.guarantorLine(g.name, g.relation))),
    P.confirmText(input.buyer.phone),
  ];
}

/** PDF договора: товар, цена, график, условия, поручители, подписи. */
export async function renderContractPdf(input: ContractPdfInput): Promise<Buffer> {
  if (input.items.some((i) => isForbiddenGoods(i.name))) {
    throw new Error("в договоре товар, который нельзя продать в рассрочку");
  }
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGIN, bottom: MARGIN + 16, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: { Title: P.title(input.number), Producer: "Rassrochka", Creator: "Rassrochka" },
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

  doc.font("bold").fontSize(14).text(P.title(input.number), left, MARGIN, { width });
  doc.moveDown(0.2);
  para(P.date(formatDate(input.date)));

  doc.moveDown(0.6);
  doc.font("bold").fontSize(10).text(`${P.seller}: `, { continued: true });
  doc
    .font("regular")
    .text(
      P.sellerLine(input.seller.name, input.seller.inn, input.seller.address, input.seller.phone),
    );
  doc.moveDown(0.2);
  doc.font("bold").text(`${P.buyer}: `, { continued: true });
  doc
    .font("regular")
    .text(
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
  const regular = input.schedule[0]?.amountKop ?? 0n;
  const last = input.schedule.at(-1)?.amountKop ?? 0n;
  para(P.payments(input.schedule.length, formatRub(regular), formatRub(last)));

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

  // Подписи — блоком, не разрывая страницу.
  const signers = [
    [P.signSeller, input.seller.name],
    [P.signBuyer, input.buyer.name],
    ...input.guarantors.map((g) => [P.signGuarantor, g.name]),
  ] as const;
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

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - MARGIN;
    doc.page.margins.bottom = 0;
    doc
      .font("regular")
      .fontSize(8)
      .fillColor("#666666")
      .text(P.footer(input.number), left, y, { width: width / 2, lineBreak: false })
      .text(P.page(i - range.start + 1, range.count), left + width / 2, y, {
        width: width / 2,
        align: "right",
        lineBreak: false,
      });
  }
  doc.end();
  return done;
}
