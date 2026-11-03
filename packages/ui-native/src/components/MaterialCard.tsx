// MaterialCard — аналог металлических карт Revolut (09 §2.3): одна на экран и
// только под главной суммой. Линейный градиент 145° (material.gradient), радиальный
// блик из правого верхнего угла. Глубина: тень в светлой теме, внутренний
// край 1 px в тёмной. Текст внутри — тон onMaterial / onMaterialSecondary.

import { material, size } from "@rasrochka/tokens";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useId } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";

/** Точки начала и конца для угла CSS (0° — вверх, 90° — вправо) в долях блока. */
export function gradientPoints(angle: number) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad) / 2;
  const dy = -Math.cos(rad) / 2;
  return { start: { x: 0.5 - dx, y: 0.5 - dy }, end: { x: 0.5 + dx, y: 0.5 + dy } };
}

const POINTS = gradientPoints(material.gradient.angle);

export interface MaterialCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function MaterialCard({ children, style }: MaterialCardProps) {
  const { scheme } = useTheme();
  const glintId = `glint${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <View
      style={[
        { borderRadius: material.radius, borderCurve: "continuous" },
        scheme === "light" ? { boxShadow: material.depth.light } : null,
        style,
      ]}
    >
      <LinearGradient
        colors={[material.gradient.from, material.gradient.to]}
        start={POINTS.start}
        end={POINTS.end}
        style={{
          borderRadius: material.radius,
          borderCurve: "continuous",
          padding: material.padding,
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
            <RadialGradient id={glintId} cx="100%" cy="0%" fx="100%" fy="0%" r="90%">
              <Stop
                offset="0"
                stopColor={material.glint.color}
                stopOpacity={material.glint.opacity}
              />
              <Stop offset={material.glint.stop} stopColor={material.glint.color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${glintId})`} />
        </Svg>
        {children}
      </LinearGradient>
      {scheme === "dark" ? (
        <View
          aria-hidden
          style={[
            StyleSheet.absoluteFill,
            {
              pointerEvents: "none",
              borderRadius: material.radius,
              borderCurve: "continuous",
              borderWidth: size.hairline,
              borderColor: material.edge,
            },
          ]}
        />
      ) : null}
    </View>
  );
}
