// Срок платежа глазами покупателя (11.11.2026, «Рассрочки» и «Платежи»): одна
// подпись и один знак на карточке рассрочки, герое, календаре платежей и
// графике договора. Состояние срока — dueState (packages/rules), слова —
// t.buyer.due, тон и значок — STATUS_LOOK.schedule (как у StatusPill):
// просрочен — красный ⚠, сегодня и скоро — фирменный, позже — серый, оплачен — ✓.
// Плитка даты — день крупно, месяц под ним; подложка — тон статуса.

import { type DueState, statusLook } from "@rasrochka/rules";
import { formatMonthShort, t } from "@rasrochka/texts";
import { radius, size, space, toneColors } from "@rasrochka/tokens";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { type PaymentStatus, StatusPill, StatusText } from "../components/StatusPill";
import { useTheme } from "../theme/ThemeProvider";

export type DueLike = DueState | "paid";

const STATUS: Record<DueState["kind"], PaymentStatus> = {
  overdue: "overdue",
  // Срок прошёл, льготные дни идут — ещё не просрочка: жёлтым, песочные часы.
  late: "pending",
  today: "today",
  soon: "next",
  later: "future",
};

/** Статус графика (тон и значок) и подпись срока: «Через 5 дней», «Просрочка · 3 дня». */
export function dueStatus(due: DueLike): { status: PaymentStatus; label: string } {
  if (due === "paid") return { status: "paid", label: t.buyer.due.paid };
  const D = t.buyer.due;
  const label =
    due.kind === "overdue"
      ? D.overdue(due.days)
      : due.kind === "late"
        ? D.late(due.days)
        : due.kind === "today"
          ? D.today
          : due.days === 1
            ? D.tomorrow
            : D.inDays(due.days);
  return { status: STATUS[due.kind], label };
}

export interface DueTextProps {
  due: DueLike;
  /** `pill` — пилюлей на карточке, `text` — значком и словом в строке списка. */
  variant?: "text" | "pill";
}

/** Срок значком и словом: «⏰ Через 2 дня», «⚠ Просрочка · 3 дня». */
export function DueText({ due, variant = "text" }: DueTextProps) {
  const { status, label } = dueStatus(due);
  return variant === "pill" ? (
    <StatusPill status={status} label={label} />
  ) : (
    <StatusText status={status} label={label} />
  );
}

export interface DateTileProps {
  /** День «YYYY-MM-DD». */
  date: string;
  /** Статус строки: подложка плитки — его тон (просрочен — красная, сегодня — фирменная). */
  status?: PaymentStatus;
  /** Следующий к оплате (12.11.2026): плитка залита фирменным цветом. */
  strong?: boolean;
}

/** Плитка даты слева в строке платежа: «5» крупно, «дек.» под ним. */
export function DateTile({ date, status = "future", strong = false }: DateTileProps) {
  const { colors } = useTheme();
  const tone = toneColors[statusLook("schedule", status).tone];
  return (
    <View
      aria-hidden
      style={{
        minWidth: size.avatar,
        minHeight: size.avatar,
        paddingHorizontal: space.xxs,
        borderRadius: radius.md,
        borderCurve: "continuous",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: strong ? colors.brand : colors[tone.soft],
      }}
    >
      <AppText variant="bodyStrong" tone={strong ? "onBrand" : tone.ink} numeric>
        {String(Number(date.slice(8, 10)))}
      </AppText>
      <AppText variant="caption" tone={strong ? "onBrand" : tone.ink}>
        {formatMonthShort(date.slice(0, 7))}
      </AppText>
    </View>
  );
}
