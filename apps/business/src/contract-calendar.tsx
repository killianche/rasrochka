// docs/design-refs/linear/approved/2026-11-27/calendar-deposit-wallet-v2
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  icons,
  type ScheduleItem,
  useTheme,
} from "@rasrochka/ui-native";
import { useState } from "react";
import { View } from "react-native";
import { Path, Svg } from "react-native-svg";

export function DueFlag() {
  const { colors } = useTheme();
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        d="M5 21V4m0 1c5-5 9 4 15 0v10c-6 4-10-5-15 0"
        stroke={colors.mute}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function ContractCalendar({ items }: { items: ScheduleItem[] }) {
  const [expanded, expand] = useState(false);
  const first = items.findIndex((i) => i.status !== "paid" && i.status !== "down");
  const limit = Math.max(4, first + 3);
  const visible = expanded ? items : items.slice(0, limit);
  return (
    <Card style={{ padding: space.md, gap: space.md }}>
      <AppText variant="heading" role="heading">
        Календарь договора
      </AppText>
      {visible.map((item) => (
        <CalendarEntry key={item.key} item={item} />
      ))}
      {items.length > limit ? (
        <Button
          variant="outline"
          title={expanded ? "Свернуть" : `Показать ещё · ${items.length - limit}`}
          onPress={() => expand(!expanded)}
        />
      ) : null}
    </Card>
  );
}

function CalendarEntry({ item }: { item: ScheduleItem }) {
  const [day, month] = item.date.split(/\s+/);
  const { status, paidKop, waivedKop, amountKop } = item;
  const late = status === "overdue";
  const icon = {
    paid: icons.CircleCheck,
    down: icons.Wallet,
    overdue: icons.CircleAlert,
    future: icons.Circle,
    partial: icons.Clock,
    next: icons.Clock,
  }[status];
  const note =
    item.note ??
    {
      down: "Оплачен",
      paid: "Оплачен",
      partial: "Частично оплачен",
      overdue: "Просрочен",
      future: "По графику",
      next: "Следующий платёж",
    }[status];
  return (
    <View
      accessible
      style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start", flexWrap: "wrap" }}
    >
      <View style={{ minWidth: 55 }}>
        <AppText numeric variant="heading">
          {day?.padStart(2, "0")}
        </AppText>
        <AppText variant="small" tone="mute">
          {month}
        </AppText>
      </View>
      <View style={{ flex: 1, minWidth: 110, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
          {status === "next" ? (
            <DueFlag />
          ) : (
            <Icon
              icon={icon}
              size={16}
              tone={late ? "dangerInk" : status === "down" ? "downInk" : "mute"}
            />
          )}
          <AppText variant="smallStrong" style={{ flexShrink: 1 }}>
            {status === "down" ? "Первый взнос" : `Платёж ${item.key}`}
          </AppText>
        </View>
        <AppText variant="small" tone={late ? "dangerInk" : status === "next" ? "goodInk" : "mute"}>
          {note}
        </AppText>
        {item.lateDays ? (
          <AppText variant="small" tone="warningInk">
            {t.native.schedule.paidLate(item.lateDays)}
          </AppText>
        ) : null}
        {paidKop ? (
          <AppText variant="small" tone="mute">
            {t.native.schedule.paidOf(formatRub(paidKop), formatRub(amountKop))}
          </AppText>
        ) : null}
        {waivedKop ? (
          <AppText variant="small" tone="mute">
            {t.native.schedule.waived(formatRub(waivedKop))}
          </AppText>
        ) : null}
      </View>
      <AppText variant="bodyStrong" numeric tone={late ? "dangerInk" : "ink"}>
        {formatRub(amountKop - (paidKop ?? 0n))}
      </AppText>
    </View>
  );
}
