// Публичный API ядра: чистая доменная логика без IO. Деньги — bigint копеек.
export { CoreError, type CoreErrorCode } from "./errors";
export {
  formatRub,
  formatRubCompact,
  groupDigits,
  parseRubInput,
  rubAccessibilityLabel,
  rubDecimal,
  rubInputText,
} from "./format";
export {
  type AllocateResult,
  allocate,
  dueNowOf,
  openOf,
  type ReplayPayment,
  type ReplayResult,
  remainingOf,
  replayPayments,
} from "./installments/allocate";
export { fillRemainder, weightedSplit } from "./installments/distribute";
export { addDays, addMonthsClamped } from "./installments/due-date";
export {
  checkDumChr2026,
  type DumChrCheck,
  type DumChrInput,
  type DumChrWarning,
  type DumChrWarningCode,
  formatShareBp,
} from "./installments/dum-chr-2026";
export {
  type MarkupBase,
  type MarkupInput,
  type MarkupMode,
  type MarkupRule,
  type MarkupTerms,
  markup,
  type PriceRange,
} from "./installments/markup";
export {
  type EarlyPayoffResult,
  earlyPayoff,
  openSummary,
  type ReturnFullResult,
  returnFull,
  type ScheduleSummary,
  type WaiveResult,
  waiveFromEnd,
} from "./installments/operations";
export { downRange, type Quote, type QuoteInput, quote } from "./installments/quote";
export {
  onlyLater,
  type RestructureOptions,
  type RestructureResult,
  restructure,
} from "./installments/restructure";
export {
  biweeklySchedule,
  type CustomLimits,
  type CustomRowInput,
  customSchedule,
  type ScheduleChoice,
  type ScheduleSource,
  schedule,
  scheduleFor,
} from "./installments/schedule";
export { type Split, split } from "./installments/split";
export {
  DOWN_BP_MAX,
  type LowestMonthly,
  lowestMonthly,
  MARKUP_BP_MAX,
  type MarkupKop,
  PAYMENT_ROUNDS,
  quoteAllTerms,
  quoteTariff,
  type SuggestedOption,
  suggestOptions,
  type Tariff,
  type TariffField,
  type TariffIssue,
  type TariffIssueCode,
  type TariffKop,
  type TariffQuoteRequest,
  TERM_MAX,
  TERM_MIN,
  type TermOption,
  tariffFromKop,
  validateTariff,
} from "./installments/tariff";
export type { Allocation, AllocationOrder, InstallmentRow } from "./installments/types";
export { divCeil, divFloor, divRound, RUB, sumKop } from "./money";
export { clientLetter, LETTER_RANK, LETTER_TONE, type LetterResult } from "./rating/letter";
export {
  FORMULA_VERSION,
  type MaturedPayment,
  type RatingFacts,
  type RatingOf,
  type RatingReason,
  type RatingResult,
  type RatingTier,
  type Review,
  rate,
  ratingReasonText,
  score,
} from "./rating/score";
export {
  type AgingBucket,
  agingBar,
  type Bar,
  type BarInput,
  barList,
  bars,
  type DayProgress,
  dayProgress,
  type PeriodChange,
  periodChange,
  type Sparkline,
  type StatTile,
  sparkline,
  sparklinePair,
  statTile,
} from "./visual/charts";
export {
  type ContractVisualState,
  DOT_KINDS,
  DOT_TONE,
  type DotKind,
  dotsSummary,
  downPaid,
  HISTORY_TONE,
  type HistoryItemInput,
  type HistoryKind,
  historyDots,
  monthlyKop,
  nextDueRow,
  type PaymentDot,
  type PaymentProgress,
  paymentDots,
  paymentProgress,
  paymentRibbon,
  RIBBON_LABELS_MAX,
  RIBBON_MAX,
  type RibbonKind,
  type RibbonPart,
  type ScheduleRowInput,
} from "./visual/payments";
