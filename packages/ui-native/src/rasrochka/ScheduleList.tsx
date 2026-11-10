// ScheduleList — график платежей (09 §7.2, §2.4): оплаченные приглушены,
// ближайший выделен и с бейджем, просрочка — знак и текст, частичная оплата
// видна суммой. Каждая строка для читалки — «дата, сумма, статус».
// При крупном шрифте дата и бейдж переносятся, сумма остаётся целой справа.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Badge } from "../components/Badge";
import { Card } from "../components/Card";
import { Icon } from "../components/Icon";
import { Circle, CircleCheck, CircleDashed, Clock, TriangleAlert } from "../components/icons";
import { StatusPill } from "../components/StatusPill";
import { useLargeTextLayout } from "../theme/ThemeProvider";
import { Money } from "./Money";
import { speakable } from "./speech";

export type ScheduleStatus = "paid" | "next" | "future" | "overdue" | "partial";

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
}

const STATUS_WORDS: Record<ScheduleStatus, string> = {
  paid: t.native.scheduleStatus.paid,
  next: t.native.scheduleStatus.next,
  future: t.native.scheduleStatus.future,
  overdue: t.native.scheduleStatus.overdue,
  partial: t.native.scheduleStatus.partial,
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
  const paid = item.status === "paid";
  const strong = item.status === "next" || item.status === "overdue";
  const icon = {
    paid: <Icon icon={CircleCheck} tone="mute" size={size.iconMedium} />,
    next: <Icon icon={Clock} tone="ink" size={size.iconMedium} />,
    future: <Icon icon={Circle} tone="mute" size={size.iconMedium} />,
    overdue: <Icon icon={TriangleAlert} tone="danger" size={size.iconMedium} />,
    partial: <Icon icon={CircleDashed} tone="warningInk" size={size.iconMedium} />,
  }[item.status];

  const label = speakable(
    [
      item.date,
      rubAccessibilityLabel(item.amountKop),
      item.status === "partial" ? partialLabel(item) : (item.note ?? STATUS_WORDS[item.status]),
      extraLabel(item),
    ]
      .filter(Boolean)
      .join(", "),
  );

  return (
    <View
      accessible
      aria-label={label}
      style={{
        minHeight: size.touch,
        paddingVertical: space.xxs,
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
            tone={paid ? "mute" : item.status === "overdue" ? "dangerInk" : "ink"}
            style={{ flexShrink: 1 }}
          >
            {item.date}
          </AppText>
        </View>
        {item.status === "next" && item.note ? <Badge label={item.note} /> : null}
        {item.status === "overdue" ? <StatusPill status="overdue" label={item.note} /> : null}
        {item.status === "partial" ? (
          <StatusPill status="partial" label={partialLabel(item)} />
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
        tone={paid ? "mute" : "ink"}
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
