// MaterialCard — «металлическая карта» (редизайн 10.11.2026, §2.3): одна на
// экран и только под главной суммой. Цвета — из палитры темы (D-104):
// «Небо» — градиент 145° materialFrom → materialTo, голубой блик materialGlow
// из правого верхнего угла и тонкий гильош (materialLine), мягкая тень;
// «Тетрадь» — ровная светлая плашка, графитовый контур materialEdge 1,5 pt и
// сдвинутая тень цвета бренда, узора нет. Текст — тон onMaterial / onMaterialSecondary.

import { material, size, space } from "@rasrochka/tokens";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useId } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Defs, Polyline, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";

/** Точки начала и конца для угла CSS (0° — вверх, 90° — вправо) в долях блока. */
export function gradientPoints(angle: number) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad) / 2;
  const dy = -Math.cos(rad) / 2;
  return { start: { x: 0.5 - dx, y: 0.5 - dy }, end: { x: 0.5 + dx, y: 0.5 + dy } };
}

const POINTS = gradientPoints(material.angle);

/** Поле узора гильоша (в единицах viewBox): узор растягивается на свой блок. */
const GUILLOCHE_W = 360;
const GUILLOCHE_H = 220;

/**
 * Гильош — девять волн из двух синусов с нарастающей амплитудой и сдвигом фазы
 * (как в макете /tmp/redesign/*.html): геометрия, а не картинка — резкий на
 * любом экране и одинаковый в вебе и в приложениях.
 */
export function guillochePaths(lines = 9, steps = 60): string[] {
  return Array.from({ length: lines }, (_, k) => {
    const phase = k * 0.55;
    const amp = 18 + k * 3.2;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const x = (GUILLOCHE_W * i) / steps;
      const y =
        GUILLOCHE_H * 0.55 + amp * Math.sin(x / 34 + phase) + 10 * Math.sin(x / 13 + phase * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
  });
}

const GUILLOCHE = guillochePaths();
/**
 * Блок узора на карте и его вылет за правый и верхний край — геометрия узора
 * из макета (300 × 200, −40 / −20), как и числа viewBox, а не размер интерфейса.
 */
const GUILLOCHE_BOX = { width: 300, height: 200, right: -40, top: -20 } as const;

/** Внутренний отступ героя: 20 pt (поле карточки 16 + 4), как в макете. */
export const MATERIAL_PADDING = material.padding + space.xxs;

export interface MaterialCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Отступ внутри; по умолчанию — 20 pt. */
  padding?: number;
  testID?: string;
}

export function MaterialCard({
  children,
  style,
  padding = MATERIAL_PADDING,
  testID,
}: MaterialCardProps) {
  const { scheme, colors } = useTheme();
  const glowId = `glow${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <View
      testID={testID}
      style={[
        { borderRadius: material.radius, borderCurve: "continuous" },
        { boxShadow: material.depth[scheme] },
        style,
      ]}
    >
      <LinearGradient
        colors={[colors.materialFrom, colors.materialTo]}
        start={POINTS.start}
        end={POINTS.end}
        style={{
          borderRadius: material.radius,
          borderCurve: "continuous",
          padding,
          overflow: "hidden",
        }}
      >
        {/* Размер явно: у <svg> на вебе без width/height ширина по умолчанию 300 px. */}
        <Svg
          aria-hidden
          width="100%"
          height="100%"
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
        >
          <Defs>
            <RadialGradient id={glowId} cx="100%" cy="0%" rx="110%" ry="80%" fx="100%" fy="0%">
              <Stop offset="0" stopColor={colors.materialGlow} stopOpacity={1} />
              <Stop offset={material.glowStop} stopColor={colors.materialGlow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${glowId})`} />
        </Svg>
        <Svg
          aria-hidden
          testID="guilloche"
          width={GUILLOCHE_BOX.width}
          height={GUILLOCHE_BOX.height}
          viewBox={`0 0 ${GUILLOCHE_W} ${GUILLOCHE_H}`}
          preserveAspectRatio="none"
          style={styles.guilloche}
        >
          {GUILLOCHE.map((points) => (
            <Polyline
              key={points.slice(0, 24)}
              points={points}
              fill="transparent"
              stroke={colors.materialLine}
              strokeWidth={size.hairline}
            />
          ))}
        </Svg>
        {children}
      </LinearGradient>
      {/* Край — поверх градиента: волосок в «Небе», контур в «Тетради». */}
      <View
        aria-hidden
        style={[
          StyleSheet.absoluteFill,
          {
            pointerEvents: "none",
            borderRadius: material.radius,
            borderCurve: "continuous",
            borderWidth: material.edgeWidth[scheme],
            borderColor: colors.materialEdge,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Узор уходит за правый и верхний край, как в макете (right −40, top −20).
  guilloche: {
    position: "absolute",
    right: GUILLOCHE_BOX.right,
    top: GUILLOCHE_BOX.top,
    pointerEvents: "none",
  },
});
