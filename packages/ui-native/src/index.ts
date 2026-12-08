// Публичный API UI-кита «Revolut Премиум» (D-050, docs/09-design-system.md).

export { AppErrorBoundary, type AppErrorBoundaryProps } from "./components/AppErrorBoundary";
export {
  AppText,
  type AppTextProps,
  type TextTone,
  textStyle,
  toneColor,
  variantScale,
} from "./components/AppText";
export { Badge, type BadgeProps } from "./components/Badge";
export { Button, type ButtonProps, type ButtonVariant } from "./components/Button";
export { Card, type CardProps } from "./components/Card";
export { type CheckItem, CheckList, type CheckListProps } from "./components/CheckList";
export { Chip, type ChipProps } from "./components/Chip";
export {
  type ChoiceItem,
  ChoiceList,
  type ChoiceListProps,
} from "./components/ChoiceList";
export { Details, type DetailsProps } from "./components/Details";
export { DownMark } from "./components/DownMark";
export {
  DateField,
  type DateFieldProps,
  FieldShell,
  monthGrid,
  Select,
  type SelectProps,
  Stepper,
  type StepperProps,
  useFieldBox,
} from "./components/FormFields";
export { Icon, type IconProps } from "./components/Icon";
export { ICON_TILE, IconTile } from "./components/IconTile";
export { Illustration, type IllustrationProps } from "./components/Illustration";
export { Initials, type InitialsProps, initialsOf } from "./components/Initials";
export { Input, type InputProps, TextArea } from "./components/Input";
export type { LucideIcon } from "./components/icons";
export * as icons from "./components/icons";
export { LinkButton, type LinkButtonProps } from "./components/LinkButton";
export { ListRow, type ListRowProps } from "./components/ListRow";
export {
  gradientPoints,
  guillochePaths,
  MATERIAL_PADDING,
  MaterialCard,
  type MaterialCardProps,
} from "./components/MaterialCard";
export { PhotoGallery, type PhotoGalleryProps } from "./components/PhotoGallery";
export { ProductArt, type ProductArtProps } from "./components/ProductArt";
export { ProductPhoto, type ProductPhotoProps } from "./components/ProductPhoto";
export { QuickAction, type QuickActionProps } from "./components/QuickAction";
export { Screen, type ScreenProps } from "./components/Screen";
export {
  IconBadge,
  IconButton,
  type IconButtonProps,
  type IconButtonTone,
  iconButtonLook,
  ScreenHeader,
  type ScreenHeaderProps,
} from "./components/ScreenHeader";
export { SearchField, type SearchFieldProps } from "./components/SearchField";
export {
  SegmentedControl,
  type SegmentedControlProps,
  type SegmentItem,
} from "./components/SegmentedControl";
export { Sheet, type SheetProps, SheetSurface, type SheetSurfaceProps } from "./components/Sheet";
export { Skeleton, SkeletonList, type SkeletonProps, SkeletonRow } from "./components/Skeleton";
export {
  EmptyState,
  type EmptyStateProps,
  ErrorState,
  type ErrorStateProps,
  NetworkBanner,
  type NetworkBannerProps,
} from "./components/States";
export {
  lookOf,
  PAYMENT_STATUSES,
  type PaymentStatus,
  Pill,
  type StatusAppearance,
  StatusPill,
  type StatusPillProps,
  StatusText,
  statusAppearance,
} from "./components/StatusPill";
export { StopSign } from "./components/StopSign";
export { StoreLogo, type StoreLogoProps } from "./components/StoreLogo";
export { SuccessScreen, type SuccessScreenProps } from "./components/SuccessScreen";
export { type SwipeAction, SwipeRow, type SwipeRowProps } from "./components/SwipeRow";
export { TabBar, type TabBarItem } from "./components/TabBar";
export { ToggleRow, type ToggleRowProps } from "./components/ToggleRow";
export { type GalleryApp, UiGallery, type UiGalleryProps } from "./gallery/UiGallery";
export { Appear, type AppearProps } from "./motion/Appear";
export { EASE } from "./motion/easing";
export { Float, type FloatProps } from "./motion/Float";
export { PressableScale, type PressableScaleProps } from "./motion/PressableScale";
export { PulseDot } from "./motion/PulseDot";
export { AttributeList, type AttributeListProps } from "./rasrochka/AttributeList";
export { Bars, type BarsItem, type BarsProps } from "./rasrochka/Bars";
export { CatalogButton, type CatalogButtonProps } from "./rasrochka/CatalogButton";
export {
  CategoryAccordion,
  type CategoryAccordionProps,
  type CategoryNode,
  type CategoryRoot,
} from "./rasrochka/CategoryAccordion";
export { ClientMark, type ClientMarkProps } from "./rasrochka/ClientMark";
export { ContactButtons, type ContactButtonsProps } from "./rasrochka/ContactButtons";
export { ContractRow, type ContractRowProps } from "./rasrochka/ContractRow";
export { CopyField, type CopyFieldProps } from "./rasrochka/CopyField";
export { CountUpMoney, type CountUpMoneyProps } from "./rasrochka/CountUpMoney";
export {
  DateTile,
  type DateTileProps,
  type DueLike,
  DueText,
  type DueTextProps,
  dueStatus,
} from "./rasrochka/Due";
export { DueNowCard, type DueNowCardProps } from "./rasrochka/DueNowCard";
export {
  HeroChip,
  type HeroChipProps,
  HeroDivider,
  HeroDue,
  HeroFact,
  HeroFacts,
  HeroLine,
  HeroNextDue,
} from "./rasrochka/HeroParts";
export {
  type CalculatorPlan,
  InstallmentCalculator,
  type InstallmentCalculatorProps,
} from "./rasrochka/InstallmentCalculator";
export { InstallmentCard, type InstallmentCardProps } from "./rasrochka/InstallmentCard";
export { HeroUnitText, Money, type MoneyProps, type MoneyVariant } from "./rasrochka/Money";
export { MoneyHero, type MoneyHeroProps } from "./rasrochka/MoneyHero";
export { MonthRibbon, type MonthRibbonProps } from "./rasrochka/MonthRibbon";
export { NextDueCard, type NextDueCardProps } from "./rasrochka/NextDueCard";
export { NoticePlate, type NoticePlateProps } from "./rasrochka/NoticePlate";
export { OverduePlate, type OverduePlateProps } from "./rasrochka/OverduePlate";
export { PaidProgress, type PaidProgressProps } from "./rasrochka/PaidProgress";
export {
  groupByMonth,
  MonthGroup,
  type MonthGroupProps,
  monthTitle,
  PaymentLine,
  type PaymentLineProps,
} from "./rasrochka/PaymentCalendar";
export { PaymentRibbon, type PaymentRibbonProps } from "./rasrochka/PaymentRibbon";
export { PaymentRing, type PaymentRingProps } from "./rasrochka/PaymentRing";
export { PriceBars, type PriceBarsProps } from "./rasrochka/PriceBars";
export {
  FavoriteButton,
  MonthlyPill,
  PerMonthPill,
  ProductCard,
  type ProductCardProps,
  ProductSquare,
} from "./rasrochka/ProductCard";
export { ProgressLine, type ProgressLineProps, paidFraction } from "./rasrochka/ProgressLine";
export {
  type ScheduleItem,
  ScheduleList,
  type ScheduleListProps,
  type ScheduleRowLike,
  type ScheduleStatus,
  scheduleItemsFrom,
} from "./rasrochka/ScheduleList";
export {
  Count,
  type CountProps,
  SectionTitle,
  type SectionTitleProps,
} from "./rasrochka/SectionTitle";
export { changeLabel, StatTile, type StatTileProps } from "./rasrochka/StatTile";
export { SummaryCard, type SummaryCardProps } from "./rasrochka/SummaryCard";
export { TileGrid } from "./rasrochka/TileGrid";
export { type DepthKind, useDepth } from "./theme/depth";
export {
  LARGE_TEXT_LAYOUT_SCALE,
  LARGE_TEXT_SCALE,
  type Theme,
  type ThemeMode,
  ThemePalette,
  ThemeProvider,
  type ThemeProviderProps,
  useLargeTextLayout,
  useTextScale,
  useTheme,
} from "./theme/ThemeProvider";
