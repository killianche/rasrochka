// StatTile — плитка с мини-графиком в приложениях (цикл 11): тот же вид и та же
// логика, что в кабинете (apps/web/src/components/charts/stat-tile.tsx).
// Число крупно, изменение к прошлому периоду, линия всего ряда (packages/core
// statTile); мало данных — текст той же высоты, а не график из нулей.

import { type PeriodChange, statTile } from "@rasrochka/core";
import { type ChangePeriod, t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { AppText } from "../components/AppText";
import { useTheme } from "../theme/ThemeProvider";
import { FIT_TEXT_PROPS, Measure, useFit } from "./fit";

const W = 100;
const H = 24;

/** «+12 % к прошлой неделе»; null — сравнивать не с чем. Как changeText в вебе. */
export function changeLabel(change: PeriodChange, period: ChangePeriod): string | null {
  const C = t.visual.change;
  if (change.kind === "up") return C.up(change.share ?? 0, period);
  if (change.kind === "down") return C.down(change.share ?? 0, period);
  if (change.kind === "same") return C.same(period);
  if (change.kind === "new") return C.new(period);
  return null;
}

export interface StatTileProps {
  title: string;
  series: readonly number[];
  format: (value: number) => string;
  period?: ChangePeriod;
  note?: string;
  onPress?: () => void;
}

export function StatTile({ title, series, format, period = "week", note, onPress }: StatTileProps) {
  const { colors } = useTheme();
  const tile = statTile(series, W, H);
  const change = changeLabel(tile.change, period);
  const label = t.visual.tile.label(title, format(tile.value), change ?? "");
  // Число — в одну строку с ужатием (разбор цикла 12, Б-7): «112 000 ₽» не
  // рвётся на «112 / 000 / ₽» в половине ширины экрана и на крупном шрифте.
  const fit = useFit();
  const value = format(tile.value);
  const body = (
    <>
      <AppText variant="smallStrong" tone="mute">
        {title}
      </AppText>
      <View onLayout={fit.onBoxLayout}>
        <AppText variant="title" numeric {...FIT_TEXT_PROPS} fitScale={fit.scale}>
          {value}
        </AppText>
        <Measure onLayout={fit.onNaturalLayout}>
          <AppText variant="title" numeric>
            {value}
          </AppText>
        </Measure>
      </View>
      <AppText variant="small" tone={tile.change.kind === "up" ? "brandSoftInk" : "mute"} numeric>
        {note ?? change ?? " "}
      </AppText>
      {tile.enoughData ? (
        <Svg
          width="100%"
          height={size.tileSpark}
          viewBox={`-2 -2 ${W + 4} ${H + 4}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          <Path
            d={tile.spark.path}
            fillOpacity={0}
            stroke={colors.brand}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      ) : (
        // Не меньше высоты графика, но растёт с текстом: на крупном шрифте подпись в две
        // строки не налезает на строку выше (Б-7).
        <View style={{ minHeight: size.tileSpark, justifyContent: "center" }}>
          <AppText variant="caption" tone="mute">
            {t.visual.tile.fewData}
          </AppText>
        </View>
      )}
    </>
  );
  const style = { gap: space.xxs, padding: space.lg, borderRadius: radius.lg } as const;
  return onPress ? (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => ({
        ...style,
        backgroundColor: pressed ? colors.surfacePressed : colors.surface,
      })}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible aria-label={label} style={{ ...style, backgroundColor: colors.surface }}>
      {body}
    </View>
  );
}
