// InstallmentCard — карточка рассрочки покупателя (11.11.2026, владелец:
// «скучно и непонятно»): фото товара (нет фото — рисунок вида
// товара), название и магазин, пилюля статуса, если не «действует». Ниже —
// плитка ближайшего платежа: сумма, дата и срок словом («Через 5 дней»,
// «Сегодня»); при просрочке плитка красная — «К оплате сейчас» и «Просрочка ·
// 3 дня». Внизу — полоса «Оплачено 2 из 6 платежей · осталось 35 368 ₽»,
// заливается по очереди за карточками. Нажатие — договор.
// Одна карточка на «Рассрочки» (действующие и закрытые) — меняется в одном месте.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import type { DueState } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { motion, radius, space } from "@rasrochka/tokens";
import type { ImageSource } from "expo-image";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { ProductArt } from "../components/ProductArt";
import { ProductPhoto } from "../components/ProductPhoto";
import { Appear } from "../motion/Appear";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { DueText, dueStatus } from "./Due";
import { Money } from "./Money";
import { PaidProgress } from "./PaidProgress";

const C = t.buyer.card;

export interface InstallmentCardProps {
  title: string;
  store: string;
  /** Фото товара; без него — рисунок вида товара по названию. */
  photo?: ImageSource | number | null;
  /** Статус не «действует» — пилюлей справа сверху («Ждёт подтверждения», «Погашен»). */
  pill?: ReactNode;
  /** Подпись пилюли для диктора. */
  pillLabel?: string;
  /**
   * Полоса: закрыто по графику (оплачено и списано) и принятый взнос (своей частью,
   * D-103) из всего вместе со взносом; платежей, остаток.
   */
  progress?: {
    paidKop: bigint;
    downKop?: bigint;
    totalKop: bigint;
    paidCount: number;
    totalCount: number;
    remainingKop: bigint;
  };
  /** Ближайший платёж: сумма, дата словами («5 декабря») и срок (dueState). */
  next?: { amountKop: bigint; date: string; due: DueState };
  /** Просрочка по договору (сумма к оплате сейчас); дни — в next.due. */
  overdue?: { amountKop: bigint; due: DueState };
  /** Место на экране: появление и заливка полосы по очереди. */
  index?: number;
  onPress?: () => void;
  accessibilityHint?: string;
}

export function InstallmentCard({
  title,
  store,
  photo,
  pill,
  pillLabel,
  progress,
  next,
  overdue,
  index = 0,
  onPress,
  accessibilityHint,
}: InstallmentCardProps) {
  const { colors } = useTheme();
  const due = overdue ? overdue.due : next?.due;
  const dueLabel = due ? dueStatus(due).label : null;
  const paidText = progress ? C.paidCount(progress.paidCount, progress.totalCount) : null;
  const label = [
    title,
    store,
    pillLabel,
    overdue
      ? `${t.buyer.home.dueNow}: ${rubAccessibilityLabel(overdue.amountKop)}, ${dueLabel}`
      : next
        ? `${C.next}: ${next.date}, ${rubAccessibilityLabel(next.amountKop)}, ${dueLabel}`
        : null,
    paidText,
    progress && progress.remainingKop > 0n
      ? C.leftMoney(rubAccessibilityLabel(progress.remainingKop))
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  const body = (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        {photo ? <ProductPhoto source={photo} title={title} /> : <ProductArt title={title} />}
        <View style={{ flex: 1, minWidth: 0, gap: space.xxs / 2 }}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {title}
          </AppText>
          <AppText variant="small" tone="mute" numberOfLines={1}>
            {store}
          </AppText>
        </View>
        {pill ? <View style={{ flexShrink: 1, maxWidth: "45%" }}>{pill}</View> : null}
      </View>

      {overdue || next ? (
        <View
          testID={overdue ? "installment-overdue" : "installment-next"}
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: space.md,
            rowGap: space.xs,
            padding: space.md,
            borderRadius: radius.md,
            borderCurve: "continuous",
            backgroundColor: overdue ? colors.dangerSoft : colors.surface2,
          }}
        >
          <View style={{ gap: space.xxs / 2, flexShrink: 1 }}>
            <AppText variant="small" tone={overdue ? "dangerInk" : "mute"} numeric>
              {overdue ? t.buyer.home.dueNow : `${C.next} · ${next?.date}`}
            </AppText>
            <Money
              kop={overdue ? overdue.amountKop : (next?.amountKop ?? 0n)}
              variant="strong"
              tone={overdue ? "dangerInk" : "ink"}
            />
          </View>
          {due ? <DueText due={due} variant="pill" /> : null}
        </View>
      ) : null}

      {progress ? (
        <PaidProgress
          paidKop={progress.paidKop}
          totalKop={progress.totalKop}
          {...(progress.downKop ? { downKop: progress.downKop } : {})}
          label={paidText ?? ""}
          {...(progress.remainingKop > 0n
            ? { aside: C.leftMoney(formatRub(progress.remainingKop)) }
            : {})}
          delay={motion.rise + index * motion.step}
          segments={{
            total: progress.totalCount,
            paid: progress.paidCount,
            overdue: overdue !== undefined,
            down: (progress.downKop ?? 0n) > 0n,
          }}
        />
      ) : null}
    </Card>
  );

  return (
    <Appear index={index}>
      {onPress ? (
        <PressableScale
          role="button"
          aria-label={label}
          accessibilityHint={accessibilityHint}
          onPress={onPress}
          faceStyle={() => null}
        >
          {body}
        </PressableScale>
      ) : (
        <View accessible aria-label={label}>
          {body}
        </View>
      )}
    </Appear>
  );
}
