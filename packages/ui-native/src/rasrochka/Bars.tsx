// Bars — столбики в приложениях (цикл 11): тот же вид и та же логика, что в
// кабинете (apps/web/src/components/charts/bars.tsx). Высоты — packages/core
// bars (сумма столбиков = сумма периодов), короткая сумма над столбиком,
// пустой период — пунктир и «нет». С onPick столбик — кнопка не меньше 44 pt.
// Рост — один раз при первом показе; при уменьшении движения — сразу.

import { bars, formatRub, formatRubCompact } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Pressable, View } from "react-native";
import { AppText } from "../components/AppText";
import { Appear } from "../motion/Appear";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { FIT_TEXT_PROPS } from "./fit";

export interface BarsItem {
  key: string;
  /** Под столбиком: «5 нояб.». */
  label: string;
  /** Для диктора: «5–11 ноября». */
  fullLabel: string;
  amountKop: number;
  count: number;
}

export interface BarsProps {
  title: string;
  items: readonly BarsItem[];
  selectedKey?: string | null;
  onPick?: (key: string) => void;
  tall?: boolean;
}

export function Bars({ title, items, selectedKey, onPick, tall = false }: BarsProps) {
  const { colors } = useTheme();
  // Крупный шрифт (цикл 13): суммы над узкими столбиками не помещаются даже
  // ужатыми («43 т…») — над столбиками их нет, сумма выбранного (или самого
  // большого) столбика — строкой под графиком во всю ширину.
  const large = useLargeTextLayout();
  const V = t.visual.bars;
  const b = bars(items, { minFraction: 0.04 });
  const height = tall ? size.barsTall : size.bars;
  const part = (i: number) => {
    const x = b.bars[i];
    const name = items[i]?.fullLabel ?? "";
    return x?.empty ? V.empty(name) : V.part(name, formatRub(BigInt(x?.amountKop ?? 0)));
  };
  const focusIndex = (() => {
    const picked = items.findIndex((x) => x.key === selectedKey);
    if (picked >= 0) return picked;
    let best = 0;
    b.bars.forEach((x, i) => {
      if (x.amountKop > (b.bars[best]?.amountKop ?? 0)) best = i;
    });
    return best;
  })();
  const chart = (
    <View
      accessible={!onPick}
      role={onPick ? undefined : "img"}
      aria-label={V.label(
        title,
        items.map((_, i) => part(i)),
      )}
      style={{ flexDirection: "row", alignItems: "flex-end", gap: space.xs }}
    >
      {b.bars.map((x, i) => {
        const item = items[i] as BarsItem;
        const selected = selectedKey === x.key;
        const dim = selectedKey !== undefined && selectedKey !== null && !selected;
        const body = (
          <View key={x.key} style={{ alignItems: "center", gap: space.xxs, minHeight: size.touch }}>
            {/* Одна строка с ужатием, а не «43 т…» на крупном шрифте (Б-7). */}
            {large ? null : (
              <AppText variant="caption" tone="mute" numeric {...FIT_TEXT_PROPS} aria-hidden>
                {x.empty ? t.today.forecast.barEmpty : formatRubCompact(BigInt(x.amountKop))}
              </AppText>
            )}
            <View
              style={{ height, width: "100%", justifyContent: "flex-end", alignItems: "center" }}
            >
              {x.empty ? (
                <View
                  style={{
                    width: "100%",
                    borderTopWidth: size.hairline,
                    borderStyle: "dashed",
                    borderColor: colors.hairline,
                  }}
                />
              ) : (
                <Appear
                  index={i / 3}
                  style={{ width: "100%", height: `${x.fraction * 100}%`, alignItems: "center" }}
                >
                  <View
                    style={{
                      flex: 1,
                      width: "100%",
                      maxWidth: size.touch,
                      borderTopLeftRadius: radius.sm,
                      borderTopRightRadius: radius.sm,
                      // Невыбранный — контур фирменного цвета (≥ 3:1), а не бледная заливка (Б-6).
                      ...(dim
                        ? {
                            borderWidth: size.selectedEdge,
                            borderBottomWidth: 0,
                            borderColor: colors.brand,
                          }
                        : { backgroundColor: colors.brand }),
                    }}
                  />
                </Appear>
              )}
            </View>
            {/* Дата под столбиком: на крупном шрифте одна строка резалась многоточием
                («5 но…», Ш8) — там она переносится в две строки целиком. */}
            <AppText
              variant="caption"
              tone="mute"
              {...(large ? { style: { textAlign: "center" } } : FIT_TEXT_PROPS)}
              aria-hidden
            >
              {item.label}
            </AppText>
          </View>
        );
        return onPick ? (
          <Pressable
            key={x.key}
            role="button"
            aria-label={part(i)}
            aria-selected={selected}
            onPress={() => onPick(x.key)}
            style={({ pressed }) => ({
              flex: 1,
              minWidth: 0,
              borderRadius: radius.md,
              paddingTop: space.xs,
              ...(selected || pressed ? { backgroundColor: colors.surfacePressed } : {}),
            })}
          >
            {body}
          </Pressable>
        ) : (
          <View key={x.key} style={{ flex: 1, minWidth: 0 }}>
            {body}
          </View>
        );
      })}
    </View>
  );
  if (!large) return chart;
  return (
    <View style={{ gap: space.sm }}>
      {chart}
      <AppText variant="small" numeric aria-hidden>
        {part(focusIndex)}
      </AppText>
    </View>
  );
}
