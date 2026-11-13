// Что показывает общий блок — одна правка для веба и приложений (D-115, фаза 3):
// поля, порядок, подписи (из packages/texts), готовые суммы и тон. Компоненты
// apps/web и packages/ui-native только рисуют то, что вернули эти функции.
export type { Audience } from "./audience";
export {
  type ContractHeroInput,
  type ContractHeroView,
  contractHero,
  type HeroRow,
} from "./contract-hero";
export {
  type BuyerContractRow,
  type BuyerContractRowInput,
  buyerContractRow,
  type ContractStatusView,
  contractStatusView,
  type StoreContractRow,
  type StoreContractRowInput,
  storeContractRow,
} from "./contract-row";
export {
  HISTORY_FACT_LABELS,
  type HistoryFact,
  type HistoryFactTone,
  type HistorySummaryInput,
  type HistorySummaryView,
  historySummaryView,
} from "./history";
export { type PaymentInput, type PaymentView, paymentView } from "./payment";
export { type RatingTierView, type RatingTone, ratingTierView } from "./rating";
export {
  formatStars,
  type ReviewInput,
  type ReviewTagView,
  type ReviewTone,
  type ReviewView,
  reviewTagView,
  reviewView,
} from "./reviews";
