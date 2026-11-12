// ScheduleList — график платежей (09 §7.2, §2.4): оплаченные — голубая галочка
// и обычный цвет, предстоящие — серым (12.11.2026), ближайший выделен и с бейджем, просрочка — знак и текст, частичная оплата
// видна суммой. Каждая строка для читалки — «дата, сумма, статус».
// При крупном шрифте дата и бейдж переносятся, сумма остаётся целой справа.
// Первый взнос (D-103) — первой строкой: сиреневый кошелёк и пилюля «Взнос».

import { formatRub, nextDueRow, rubAccessibilityLabel } from "@rasrochka/core";
import { daysBetween } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Badge } from "../components/Badge";
import { Card } from "../components/Card";
import { Icon } from "../components/Icon";
import {
  Circle,
  CircleCheck,
  CircleDashed,
  Clock,
  TriangleAlert,
  Wallet,
} from "../components/icons";
import { StatusPill } from "../components/StatusPill";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { Money } from "./Money";
import { speakable } from "./speech";

export type ScheduleStatus = "paid" | "next" | "future" | "overdue" | "partial" | "down";

export interface ScheduleItem {
  key: string;
  /** Дата словами: «5 декабря». */
  date: string;
  amountKop: bigint;
  status: ScheduleStatus;
  /** Бейдж ближайшего («через 3 дня») или подпись просрочки («Просрочка 3 дня»). */
  note?: string;
  /** Сколько уже внесено по частичному платежу. */
  paidKop?: bigint;
  /** Сколько списал магазин (скидка, прощение, возврат): в amountKop уже не входит. */
  waivedKop?: bigint;
  /** Оплачен позже срока — на сколько дней (карточка договора у прилавка). */
  lateDays?: number;
}

/** Строка графика, как её отдаёт API (договор покупателя и договор в магазине). */
export interface ScheduleRowLike {
  seq: number;
  dueDate: string;
  amountKop: number;
  paidKop: number;
  waivedKop: number;
  /** paid | due | overdue | upcoming — считает база (app_contract_recalc). */
  status: string;
  lateDays?: number | null;
}

/**
 * Строки списка из графика API: статус — из базы, «ближайший» — первая
 * неоплаченная. `late` — показать опоздание (приложение магазина: «где были
 * задержки»): у оплаченной «с опозданием N дн.» (lateDays базы, после льготных
 * дней), у просроченной — дни от срока до `late.today` в пилюле, как
 * overdueDays в «Сегодня» и «Найти».
 */
export function scheduleItemsFrom(
  rows: readonly ScheduleRowLike[],
  { late }: { late?: { today: string } } = {},
): ScheduleItem[] {
  // Следующий к оплате — как на ленте и в подвале героя (`nextDueRow`, 12.11.2026).
  const next = nextDueRow(rows);
  return rows.map((r) => {
    const closed = r.paidKop + r.waivedKop >= r.amountKop;
    const status: ScheduleStatus = closed
      ? "paid"
      : r.status === "overdue"
        ? "overdue"
        : r === next
          ? "next"
          : r.paidKop > 0
            ? "partial"
            : "future";
    const paidLate = late ? (r.lateDays ?? 0) : 0;
    const overdueDays = late ? daysBetween(r.dueDate, late.today) : 0;
    // Сумма строки — сколько платить: списанное магазином в неё не входит (как в кабинете).
    return {
      key: String(r.seq),
      date: formatDayMonth(r.dueDate),
      amountKop: BigInt(r.amountKop - r.waivedKop),
      status,
      ...(r.paidKop > 0 && !closed ? { paidKop: BigInt(r.paidKop) } : {}),
      ...(r.waivedKop > 0 ? { waivedKop: BigInt(r.waivedKop) } : {}),
      ...(paidLate > 0 && status === "paid" && r.paidKop > 0 ? { lateDays: paidLate } : {}),
      ...(overdueDays > 0 && status === "overdue"
        ? { note: t.native.schedule.overdueDays(overdueDays) }
        : {}),
    };
  });
}

const STATUS_WORDS: Record<ScheduleStatus, string> = {
  paid: t.native.scheduleStatus.paid,
  next: t.native.scheduleStatus.next,
  future: t.native.scheduleStatus.future,
  overdue: t.native.scheduleStatus.overdue,
  partial: t.native.scheduleStatus.partial,
  down: t.native.scheduleStatus.down,
};

function partialLabel(item: ScheduleItem): string {
  return t.native.schedule.paidOf(formatRub(item.paidKop ?? 0n), formatRub(item.amountKop));
}

/** Подпись под датой: частичная оплата у просроченного и ближайшего, списанное магазином. */
function extraLabel(item: ScheduleItem): string {
  return [
    item.paidKop && item.status !== "partial" ? partialLabel(item) : "",
    item.waivedKop ? t.native.schedule.waived(formatRub(item.waivedKop)) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function Row({ item, large }: { item: ScheduleItem; large: boolean }) {
  const { colors } = useTheme();
  const isNext = item.status === "next";
  // Впереди — серым, оплаченные — обычным цветом (12.11.2026: «оплаченные выделяй, предстоящие серые»).
  const ahead = item.status === "future";
  const strong = item.status === "next" || item.status === "overdue";
  const icon = {
    paid: <Icon icon={CircleCheck} color={colors.brand} size={size.iconMedium} />,
    next: <Icon icon={Clock} color={colors.brand} size={size.iconMedium} />,
    future: <Icon icon={Circle} tone="mute" size={size.iconMedium} />,
    overdue: <Icon icon={TriangleAlert} tone="danger" size={size.iconMedium} />,
    partial: <Icon icon={CircleDashed} tone="warningInk" size={size.iconMedium} />,
    down: <Icon icon={Wallet} tone="down" size={size.iconMedium} />,
  }[item.status];

  const label = speakable(
    [
      item.date,
      rubAccessibilityLabel(item.amountKop),
      item.status === "partial" ? partialLabel(item) : (item.note ?? STATUS_WORDS[item.status]),
      item.lateDays ? t.native.schedule.paidLateSpoken(item.lateDays) : "",
      extraLabel(item),
    ]
      .filter(Boolean)
      .join(", "),
  );

  return (
    <View
      accessible
      aria-label={isNext ? `${label}, ${t.contracts.card.awaitingPay}` : label}
      testID={isNext ? "schedule-next" : undefined}
      style={{
        minHeight: size.touch,
        paddingVertical: space.xxs,
        // Следующий к оплате (12.11.2026, «выделить, что ждём оплаты»): на brand-soft в рамке.
        ...(isNext
          ? {
              marginHorizontal: -space.sm,
              marginVertical: space.xxs,
              paddingHorizontal: space.sm - size.selectedEdge,
              paddingVertical: space.xs,
              borderRadius: radius.md,
              borderCurve: "continuous" as const,
              borderWidth: size.selectedEdge,
              borderColor: colors.brand,
              backgroundColor: colors.brandSoft,
            }
          : {}),
        flexDirection: "row",
        // При крупном шрифте сумма целиком уходит на строку ниже, а не наезжает на дату.
        flexWrap: large ? "wrap" : "nowrap",
        alignItems: "center",
        columnGap: space.md,
      }}
    >
      <View
        style={{
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: large ? "auto" : 0,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: space.sm,
          rowGap: space.xxs,
        }}
      >
        {/* Иконка и дата не разлучаются при переносе, бейдж может уйти ниже. */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexShrink: 1 }}>
          {icon}
          <AppText
            variant={strong ? "bodyStrong" : "body"}
            tone={ahead ? "mute" : item.status === "overdue" ? "dangerInk" : "ink"}
            style={{ flexShrink: 1 }}
          >
            {item.date}
          </AppText>
        </View>
        {isNext ? <Badge label={item.note ?? t.contracts.card.awaitingPay} /> : null}
        {item.status === "overdue" ? <StatusPill status="overdue" label={item.note} /> : null}
        {item.status === "partial" ? (
          <StatusPill status="partial" label={partialLabel(item)} />
        ) : null}
        {item.status === "down" ? <StatusPill status="down" /> : null}
        {item.lateDays ? (
          <AppText variant="small" tone="warningInk" numeric>
            {t.native.schedule.paidLate(item.lateDays)}
          </AppText>
        ) : null}
        {extraLabel(item) ? (
          <AppText variant="small" tone="mute" numeric>
            {extraLabel(item)}
          </AppText>
        ) : null}
      </View>
      <Money
        kop={item.amountKop}
        variant={strong ? "strong" : "body"}
        tone={ahead ? "mute" : "ink"}
        aria-hidden
        style={{ marginLeft: "auto" }}
      />
    </View>
  );
}

export interface ScheduleListProps {
  items: readonly ScheduleItem[];
  /** Подпись списка для читалки. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function ScheduleList({ items, label = t.native.schedule.title, style }: ScheduleListProps) {
  const large = useLargeTextLayout();
  return (
    <Card variant="list" style={[{ paddingVertical: space.xs }, style]}>
      <View role="list" aria-label={label}>
        {items.map((item) => (
          <Row key={item.key} item={item} large={large} />
        ))}
      </View>
    </Card>
  );
}
