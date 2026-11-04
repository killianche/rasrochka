// Типы эталонов docs/spec/*.reference.mjs для разностных тестов.
// В эталоне деньги — number копеек, в ядре — bigint.

declare module "*/installments.reference.mjs" {
  export interface RefRow {
    seq: number;
    due: string;
    amount: number;
    paid: number;
    waived?: number;
  }
  export interface RefQuote {
    price: number;
    down: number;
    financed: number;
    markup: number;
    total: number;
    remaining: number;
    regular: number;
    last: number;
    termMonths: number;
    minDown: number;
    maxDown: number;
    unitUsed: number;
  }
  export interface RefDumChrCheck {
    shareOfPriceBp: number;
    capBp: number | null;
    ok: boolean;
    warnings: { code: string; text: string }[];
  }
  export function split(
    remaining: number,
    n: number,
    unit: number,
  ): { regular: number; last: number; unitUsed: number };
  export function markup(input: object): number;
  export function quote(input: object): RefQuote;
  export function schedule(
    q: Pick<RefQuote, "termMonths" | "regular" | "last" | "remaining">,
    firstDue: string,
  ): RefRow[];
  export function allocate(
    rows: RefRow[],
    amount: number,
    order?: string,
  ): { seq: number; amount: number }[];
  export function restructure(
    rows: RefRow[],
    opts: { fromSeq: number; newCount: number; firstDue: string; paymentRound?: number },
  ): { rest: number; rows: RefRow[] };
  type RefAllocation = { seq: number; amount: number };
  export function earlyPayoff(
    rows: RefRow[],
    discount?: number,
  ): {
    pay: number;
    discount: number;
    allocations: RefAllocation[];
    waivers: RefAllocation[];
    rows: RefRow[];
  };
  export function waiveFromEnd(
    rows: RefRow[],
    amount: number,
  ): { amount: number; waivers: RefAllocation[]; rows: RefRow[]; closes: boolean };
  export function returnFull(
    rows: RefRow[],
    down: number,
  ): { annulled: number; refund: number; waivers: RefAllocation[]; rows: RefRow[] };
  export function checkDumChr2026(input: {
    price: number;
    markup: number;
    termMonths: number;
  }): RefDumChrCheck;
}

declare module "*/rating.reference.mjs" {
  export interface RefFacts {
    matured: readonly (number | { late: number; old?: boolean })[];
    maxLate12m: number;
    closed: number;
    activeOverdueDays: number;
    procrastinator: number;
    badDebts: number;
    reviews: readonly { stars: number; weight: number }[];
  }
  export const FORMULA_VERSION: number;
  export function score(f: RefFacts): { tier: string; score: number | null; reasons: string[] };
  export const personas: [string, RefFacts][];
}
