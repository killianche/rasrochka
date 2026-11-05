// Поля форм приложений (09 §4.1, цикл 10): Выбор, Дата, Счётчик, Текст — тот
// же вид, что `Input` и поля веб-кабинета (apps/web/src/components/ui/field.tsx):
// высота `field.height`, край `field-edge`, в фокусе 2 px `brand`, ошибка —
// `danger` и текст под полем. Числа и цвета — packages/tokens/src/field.ts.
//
// Дата: на телефоне — шторка с календарём месяца (своя: системного выбора даты
// в зависимостях нет, react-native его не даёт); на вебе — системный выбор
// браузера поверх коробки поля, как в кабинете.

import { businessToday } from "@rasrochka/rules";
import { formatDate, formatMonth, t } from "@rasrochka/texts";
import { field, fieldColors, radius, size, space, typography } from "@rasrochka/tokens";
import { createElement, type ReactNode, useState } from "react";
import { Platform, Pressable, type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { ChoiceList } from "./ChoiceList";
import { Icon } from "./Icon";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  TriangleAlert,
} from "./icons";
import { IconButton } from "./ScreenHeader";
import { Sheet } from "./Sheet";

const F = t.native.fields;

/** Подпись над полем, подсказка или ошибка под ним — у всех полей одинаково. */
export function FieldShell({
  label,
  hint,
  error,
  style,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={[{ gap: field.labelGap, minWidth: 0 }, style]}>
      <AppText variant="smallStrong">{label}</AppText>
      {children}
      {error ? (
        <View aria-hidden style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
          <Icon icon={TriangleAlert} tone="danger" size={size.iconSmall} />
          <AppText variant="small" tone="dangerInk" style={{ flexShrink: 1 }}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText aria-hidden variant="small" tone="mute">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** Коробка поля: высота, край, заливка по состоянию. */
export function useFieldBox(state: { focused?: boolean; error?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  const active = Boolean(state.focused || state.error);
  const edge = active ? field.edgeActive : field.edge;
  const box: ViewStyle = {
    minHeight: field.height,
    borderRadius: field.radius,
    borderCurve: "continuous",
    borderWidth: edge,
    borderColor: state.error
      ? colors[fieldColors.error]
      : state.focused
        ? colors[fieldColors.focus]
        : colors[fieldColors.edge],
    backgroundColor: state.disabled ? colors[fieldColors.disabledFill] : colors[fieldColors.fill],
    paddingHorizontal: field.paddingX - edge,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  };
  return box;
}

// ------------------------------------------------------------------ Выбор

export interface SelectProps<T extends string> {
  label: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Выбор из списка: коробка поля со стрелкой, варианты — в шторке. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = F.pick,
  hint,
  error,
  disabled = false,
  style,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const box = useFieldBox({ error: Boolean(error), disabled, focused: open });
  const current = options.find((o) => o.value === value);
  return (
    <FieldShell label={label} hint={hint} error={error} style={style}>
      <Pressable
        role="button"
        aria-label={`${label}: ${current?.label ?? placeholder}`}
        accessibilityHint={error ?? hint}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={box}
      >
        <AppText tone={current ? "ink" : "mute"} numberOfLines={1} style={{ flex: 1 }}>
          {current?.label ?? placeholder}
        </AppText>
        <Icon icon={ChevronDown} tone="mute" size={field.icon} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        <ChoiceList
          label={label}
          showLabel={false}
          items={options}
          value={value}
          onChange={(v) => {
            if (v !== null) onChange(v);
            setOpen(false);
          }}
          style={{ marginTop: space.lg }}
        />
      </Sheet>
    </FieldShell>
  );
}

// ------------------------------------------------------------------ Дата

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Дни месяца сеткой с понедельника: null — пустая клетка до первого числа. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const lead = (first + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

export interface DateFieldProps {
  label: string;
  /** «YYYY-MM-DD» или пусто. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  hint?: string;
  error?: string;
  style?: StyleProp<ViewStyle>;
}

/** Дата нашим форматом («5 декабря 2026 г.») и значок; выбор — календарём в шторке. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  error,
  style,
}: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const box = useFieldBox({ error: Boolean(error), focused: open });
  const shown = value ? formatDate(value) : F.pickDate;
  const face = (
    <>
      <AppText tone={value ? "ink" : "mute"} numeric numberOfLines={1} style={{ flex: 1 }}>
        {shown}
      </AppText>
      <Icon icon={CalendarDays} tone="mute" size={field.icon} />
    </>
  );
  if (Platform.OS === "web") {
    // Веб-версия приложения: системный выбор даты браузера невидимо поверх коробки.
    return (
      <FieldShell label={label} hint={hint} error={error} style={style}>
        <View style={[box, { position: "relative" }]}>
          {face}
          {createElement("input", {
            type: "date",
            "aria-label": label,
            value,
            min,
            max,
            onChange: (e: { target: { value: string } }) => onChange(e.target.value),
            style: {
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              opacity: 0,
              margin: 0,
              padding: 0,
              border: 0,
              boxSizing: "border-box",
              minWidth: 0,
              cursor: "pointer",
            },
          })}
        </View>
      </FieldShell>
    );
  }
  return (
    <FieldShell label={label} hint={hint} error={error} style={style}>
      <Pressable
        role="button"
        aria-label={`${label}: ${shown}`}
        onPress={() => setOpen(true)}
        style={box}
      >
        {face}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        <Calendar
          value={value}
          {...(min ? { min } : {})}
          {...(max ? { max } : {})}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </Sheet>
    </FieldShell>
  );
}

function Calendar({
  value,
  min,
  max,
  onPick,
}: {
  value: string;
  min?: string;
  max?: string;
  onPick: (value: string) => void;
}) {
  const { colors } = useTheme();
  const start = value || min || businessToday();
  const [ym, setYm] = useState(() => ({
    y: Number(start.slice(0, 4)),
    m: Number(start.slice(5, 7)),
  }));
  const shift = (n: number) =>
    setYm(({ y, m }) => {
      const k = y * 12 + (m - 1) + n;
      return { y: Math.floor(k / 12), m: (k % 12) + 1 };
    });
  const cells = monthGrid(ym.y, ym.m);
  return (
    <View style={{ gap: space.sm, marginTop: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <IconButton icon={ChevronLeft} label={F.prevMonth} onPress={() => shift(-1)} />
        <AppText variant="bodyStrong">{formatMonth(iso(ym.y, ym.m, 1).slice(0, 7), 0)}</AppText>
        <IconButton icon={ChevronRight} label={F.nextMonth} onPress={() => shift(1)} />
      </View>
      <View style={{ flexDirection: "row" }}>
        {F.weekdays.map((d) => (
          <AppText key={d} variant="caption" tone="mute" style={{ flex: 1, textAlign: "center" }}>
            {d}
          </AppText>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((d, i) => {
          // Пустые клетки до первого числа — по месту в сетке, порядок не меняется.
          // biome-ignore lint/suspicious/noArrayIndexKey: клетки сетки месяца не переставляются
          if (d === null) return <View key={`e${i}`} style={{ width: `${100 / 7}%` }} />;
          const day = iso(ym.y, ym.m, d);
          const off = (min !== undefined && day < min) || (max !== undefined && day > max);
          const picked = day === value;
          return (
            <View key={day} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
              <PressableScale
                role="button"
                aria-label={formatDate(day)}
                aria-selected={picked}
                disabled={off}
                onPress={() => onPick(day)}
                faceStyle={() => ({
                  width: size.touch,
                  height: size.touch,
                  borderRadius: radius.full,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: picked ? colors.brand : "transparent",
                  opacity: off ? 0.35 : 1,
                })}
              >
                <AppText numeric tone={picked ? "onBrand" : "ink"}>
                  {String(d)}
                </AppText>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ Счётчик

export interface StepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  decreaseLabel: string;
  increaseLabel: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

/** «−» · число · «+» в одной рамке; кнопки — квадраты высоты поля, на пределе выключены. */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  decreaseLabel,
  increaseLabel,
  hint,
  style,
}: StepperProps) {
  const { colors } = useTheme();
  const box = useFieldBox({});
  const step = (enabled: boolean): ViewStyle => ({
    width: field.height - 2 * field.edge,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: enabled ? colors[fieldColors.stepperFill] : colors[fieldColors.disabledFill],
    opacity: enabled ? 1 : 0.5,
  });
  return (
    <FieldShell label={label} hint={hint} style={style}>
      <View
        role="group"
        aria-label={label}
        style={[
          box,
          { paddingHorizontal: 0, gap: 0, overflow: "hidden", maxWidth: field.stepperMaxWidth },
        ]}
      >
        <PressableScale
          role="button"
          aria-label={decreaseLabel}
          disabled={value <= min}
          onPress={() => onChange(Math.max(min, value - 1))}
          style={{ alignSelf: "stretch" }}
          faceStyle={() => [
            step(value > min),
            { borderRightWidth: field.edge, borderColor: colors.fieldEdge },
          ]}
        >
          <Icon icon={Minus} tone="ink" />
        </PressableScale>
        <AppText
          variant="bodyStrong"
          numeric
          aria-live="polite"
          style={{ flex: 1, textAlign: "center", fontSize: typography.body.fontSize }}
        >
          {String(value)}
        </AppText>
        <PressableScale
          role="button"
          aria-label={increaseLabel}
          disabled={value >= max}
          onPress={() => onChange(Math.min(max, value + 1))}
          style={{ alignSelf: "stretch" }}
          faceStyle={() => [
            step(value < max),
            { borderLeftWidth: field.edge, borderColor: colors.fieldEdge },
          ]}
        >
          <Icon icon={Plus} tone="ink" />
        </PressableScale>
      </View>
    </FieldShell>
  );
}
