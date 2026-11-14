// SegmentedControl — выбор одного из 2–4 вариантов (редизайн 10.11.2026, §4):
// дорожка surface2, выбранный сегмент — белая «таблетка» с тенью (в тёмной —
// край), у сегмента может быть счётчик («Просрочка 5»). При крупном шрифте
// сегменты переносятся по два в ряд, а не сжимают подписи в столбик букв.
//
// `variant="tiles"` — плитки с иконкой (способ оплаты: «Наличные», «Перевод»,
// «Терминал»): по две в ряд, выбранная — brand-soft с краем 2 px brand.

import { controlEdge, radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useDepth } from "../theme/depth";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export interface SegmentItem<T extends string> {
  value: T;
  label: string;
  /** Полная подпись для диктора, если на сегменте — короткое слово. */
  accessibilityLabel?: string;
  icon?: LucideIcon;
  /** Счётчик на сегменте: «Все 20 / Просрочка 5». */
  count?: number;
}

export interface SegmentedControlProps<T extends string> {
  items: readonly SegmentItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Подпись группы для читалки: «Тема оформления», «Срок». */
  label: string;
  /** `equal` — сегменты одной ширины (срок, тариф); `content` — по длине подписи. */
  sizing?: "equal" | "content";
  variant?: "segments" | "tiles";
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  label,
  sizing = "equal",
  variant = "segments",
  style,
}: SegmentedControlProps<T>) {
  const { colors, scheme } = useTheme();
  // Контур у всех вариантов одинаковой толщины (если тема его задаёт) — выбор не сдвигает подписи.
  const drawn = controlEdge[scheme] > 0;
  const raised = useDepth("raised");
  const large = useLargeTextLayout();
  if (variant === "tiles") {
    return (
      <View
        role="radiogroup"
        aria-label={label}
        style={[{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }, style]}
      >
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <PressableScale
              key={item.value}
              role="radio"
              aria-label={item.accessibilityLabel ?? item.label}
              aria-checked={selected}
              onPress={() => onChange(item.value)}
              style={{ flexGrow: 1, flexBasis: large ? "100%" : "40%" }}
              faceStyle={(pressed) => [
                // Тень и контур темы — первыми: свой край выбранного (brand) их перекрывает.
                selected ? null : raised,
                {
                  minHeight: size.input + space.xl,
                  padding: space.md,
                  gap: space.sm,
                  borderRadius: radius.lg,
                  borderCurve: "continuous",
                  borderWidth: size.selectedEdge,
                  borderColor: selected ? colors.brand : drawn ? colors.line : "transparent",
                  backgroundColor: selected
                    ? colors.brandSoft
                    : pressed
                      ? colors.surfacePressed
                      : colors.surface,
                },
              ]}
            >
              {item.icon ? (
                <Icon icon={item.icon} color={selected ? colors.brandSoftInk : colors.ink} />
              ) : null}
              <AppText variant="smallStrong" tone={selected ? "brandSoftInk" : "ink"}>
                {item.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>
    );
  }

  const wrap = large && items.length > 2;
  return (
    <View
      role="radiogroup"
      aria-label={label}
      style={[
        {
          flexDirection: "row",
          flexWrap: wrap ? "wrap" : "nowrap",
          gap: space.xxs,
          padding: space.xxs,
          borderRadius: wrap ? radius.lg : radius.control,
          backgroundColor: colors.surface2,
        },
        style,
      ]}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <PressableScale
            key={item.value}
            role="radio"
            aria-label={item.accessibilityLabel ?? item.label}
            aria-checked={selected}
            onPress={() => onChange(item.value)}
            style={
              wrap
                ? { flexGrow: 1, flexBasis: "40%" }
                : sizing === "content"
                  ? { flexGrow: 1, flexShrink: 1, flexBasis: "auto" }
                  : { flex: 1 }
            }
            faceStyle={(pressed) => [
              selected ? raised : null,
              {
                minHeight: size.touch,
                paddingHorizontal: space.sm,
                paddingVertical: space.xs,
                borderRadius: radius.control - space.xxs / 2,
                borderWidth: controlEdge[scheme],
                borderColor: selected && drawn ? colors.line : "transparent",
                flexDirection: "row",
                gap: space.xs,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selected
                  ? colors.surface
                  : pressed
                    ? colors.surfacePressed
                    : "transparent",
              },
            ]}
          >
            {item.icon ? (
              <Icon
                icon={item.icon}
                size={size.iconSmall}
                color={selected ? colors.ink : colors.mute}
              />
            ) : null}
            <AppText variant="smallStrong" tone={selected ? "ink" : "mute"} align="center">
              {item.label}
            </AppText>
            {item.count === undefined ? null : (
              <View
                style={{
                  minWidth: size.iconMedium,
                  height: size.iconMedium,
                  paddingHorizontal: space.xxs,
                  borderRadius: radius.sm,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selected ? colors.surface2 : colors.surface,
                }}
              >
                <AppText variant="caption" tone="mute" numeric allowFontScaling={false}>
                  {String(item.count)}
                </AppText>
              </View>
            )}
          </PressableScale>
        );
      })}
    </View>
  );
}
