// Календарь платежей покупателя (11.11.2026, «Платежи» и график договора):
// месяцы — заголовком с итогом справа («Декабрь · К оплате 14 200 ₽»), строки —
// PaymentLine: плитка даты слева (подложка — тон статуса), товар и магазин
// (или способ оплаты), сумма справа и под ней срок словом: «Сегодня»,
// «Через 2 дня», «Просрочка · 3 дня», «Принято». Одна строка на все списки
// платежей приложения: правка здесь меняет «Платежи», историю и договор сразу.

import { rubAccessibilityLabel } from "@rasrochka/core";
import { capitalize, formatDayMonth, formatMonth } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { ListRow } from "../components/ListRow";
import { type PaymentStatus, StatusText } from "../components/StatusPill";
import { Appear } from "../motion/Appear";
import { DateTile } from "./Due";
import { Money } from "./Money";

export interface PaymentLineProps {
  /** День «YYYY-MM-DD»: срок платежа или день оплаты. */
  date: string;
  amountKop: bigint;
  /** Товар («Samsung Galaxy A55») или «Платёж 2 из 6». */
  title: string;
  /** Магазин, способ оплаты, частичная оплата — строками. */
  subtitle?: string;
  /** Знак и слово под суммой: dueStatus(...) или статус принятого платежа. */
  status: { status: PaymentStatus; label: string };
  /** Оплаченная строка графика: сумма тише. */
  muted?: boolean;
  separator?: boolean;
  onPress?: () => void;
}

export function PaymentLine({
  date,
  amountKop,
  title,
  subtitle,
  status,
  muted = false,
  separator,
  onPress,
}: PaymentLineProps) {
  return (
    <ListRow
      title={title}
      titleVariant="bodyStrong"
      {...(subtitle ? { subtitle } : {})}
      leading={<DateTile date={date} status={status.status} />}
      leadingWidth={size.avatar}
      trailing={<Money kop={amountKop} variant="strong" tone={muted ? "mute" : "ink"} />}
      trailingSub={<StatusText status={status.status} label={status.label} />}
      accessibilityLabel={[
        formatDayMonth(date),
        title,
        rubAccessibilityLabel(amountKop),
        status.label,
        subtitle,
      ]
        .filter(Boolean)
        .join(", ")}
      {...(separator ? { separator } : {})}
      {...(onPress ? { onPress } : {})}
    />
  );
}

export interface MonthGroupProps {
  /** «Декабрь», «Январь 2027». */
  title: string;
  /** Итог месяца справа: «К оплате 14 200 ₽». */
  total?: string;
  /** Порядок блока на экране — для появления по очереди. */
  index?: number;
  children: ReactNode;
}

/** Месяц календаря: заголовок с итогом и карточка строк. */
export function MonthGroup({ title, total, index = 0, children }: MonthGroupProps) {
  return (
    <Appear index={index} style={{ gap: space.sm }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "baseline",
          justifyContent: "space-between",
          columnGap: space.md,
          paddingHorizontal: space.xxs,
        }}
      >
        <AppText variant="heading" role="heading">
          {title}
        </AppText>
        {total ? (
          <AppText variant="smallStrong" tone="mute" numeric>
            {total}
          </AppText>
        ) : null}
      </View>
      <Card variant="list">{children}</Card>
    </Appear>
  );
}

/** Группы по месяцам в порядке списка: [{ month: "2026-12", items }]. */
export function groupByMonth<T>(
  items: readonly T[],
  dateOf: (item: T) => string,
): { month: string; items: T[] }[] {
  const groups: { month: string; items: T[] }[] = [];
  for (const item of items) {
    const month = dateOf(item).slice(0, 7);
    const last = groups.at(-1);
    if (last && last.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return groups;
}

/** «Декабрь» в этом году, «Январь 2027» — в другом. */
export const monthTitle = (month: string, today: string): string =>
  capitalize(formatMonth(month, Number(today.slice(0, 4))));
