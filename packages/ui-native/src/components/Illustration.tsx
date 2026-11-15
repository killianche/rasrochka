// Иллюстрация «Рисунок» из общего набора (@rasrochka/illustrations) — та же, что у
// веба: цветной контур глубоким синим бренда, сдвинутая заливка бренда (D-143). Цвета —
// из токенов текущей темы («Небо», «Тетрадь»); onMaterial — цвета главной плашки. Декоративная: скрыта от диктора, смысл несёт текст рядом.
// Размер — токен size.art* («small» — строка, «hero» — вход) или side, задан заранее —
// вёрстка не прыгает. float — рисунок мягко парит (цикл 14), кроме «уменьшить движение».
import {
  type IllustrationName,
  INK,
  type InkLayer,
  inkLayers,
  inkPalette,
  inkPaletteOnMaterial,
} from "@rasrochka/illustrations";
import { size } from "@rasrochka/tokens";
import { type ReactNode, useMemo } from "react";
import { type DimensionValue, type StyleProp, View, type ViewStyle } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { Float } from "../motion/Float";
import { useTheme } from "../theme/ThemeProvider";

const SIDE = {
  small: size.artSmall,
  md: size.art,
  large: size.artLarge,
  hero: size.artHero,
} as const;

/** Один слой рисунка: заливка без контура или линия без заливки. */
function layer(l: InkLayer, color: string, key: number): ReactNode {
  // Заливка — без контура (у SVG его нет по умолчанию); линия — с прозрачной заливкой.
  const paint =
    l.mode === "fill"
      ? { fill: color }
      : {
          fill: color,
          fillOpacity: 0,
          stroke: color,
          strokeWidth: l.bold ? INK.boldStroke : INK.stroke,
          strokeLinecap: "round" as const,
          strokeLinejoin: "round" as const,
          vectorEffect: "non-scaling-stroke" as const,
        };
  const extra = l.transform ? { transform: l.transform } : {};
  const g = l.geometry;
  const shape =
    g.kind === "path" ? (
      <Path key={key} d={g.d} {...paint} {...extra} />
    ) : g.kind === "rect" ? (
      <Rect
        key={key}
        x={g.x}
        y={g.y}
        width={g.width}
        height={g.height}
        rx={g.rx}
        {...paint}
        {...extra}
      />
    ) : (
      <Circle key={key} cx={g.cx} cy={g.cy} r={g.r} {...paint} {...extra} />
    );
  return l.shifted ? (
    <G key={key} transform={`translate(${INK.shift} ${INK.shift})`}>
      {shape}
    </G>
  ) : (
    shape
  );
}

/** Сам рисунок на всю ширину и высоту рамки. */
export function InkDrawing({
  name,
  onMaterial = false,
}: {
  name: IllustrationName;
  onMaterial?: boolean;
}) {
  const { colors } = useTheme();
  const palette = useMemo(
    () => (onMaterial ? inkPaletteOnMaterial(colors) : inkPalette(colors)),
    [colors, onMaterial],
  );
  const layers = useMemo(() => inkLayers(name), [name]);
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${INK.viewBox} ${INK.viewBox}`}>
      {layers.map((l, i) => layer(l, palette[l.paint], i))}
    </Svg>
  );
}

export interface IllustrationProps {
  name: IllustrationName;
  /** Экран успеха — то же, что size="large". */
  large?: boolean;
  size?: keyof typeof SIDE;
  /** Своя сторона (pt или доля рамки) вместо токена size. */
  side?: DimensionValue;
  float?: boolean;
  /** Рисунок на главной плашке (MoneyHero): линия и заливки — цвета плашки. */
  onMaterial?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Illustration({
  name,
  large = false,
  size: kind = large ? "large" : "md",
  side,
  float = false,
  onMaterial = false,
  style,
}: IllustrationProps) {
  const edge = side ?? SIDE[kind];
  const art = (
    <View
      aria-hidden
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      testID={`art-${name}`}
      style={[{ width: edge, height: edge, aspectRatio: 1 }, style]}
    >
      <InkDrawing name={name} onMaterial={onMaterial} />
    </View>
  );
  return float ? <Float>{art}</Float> : art;
}
