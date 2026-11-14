// QR-картинка из строки (uqr — без сети и нативных модулей; рисует
// react-native-svg). Тёмным (ink) по белому (surface) — обе темы светлые (D-104) — и с полями в 2 модуля:
// так код уверенно читает и камера ноутбука, и ручной сканер.
import { useTheme } from "@rasrochka/ui-native";
import { useMemo } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { encode } from "uqr";

/** Путь SVG тёмных модулей: по квадрату 1×1 на модуль. */
export function qrPath(value: string): { path: string; modules: number } {
  const { data } = encode(value, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return { path, modules: data.length };
}

export function QrImage({ value, size, label }: { value: string; size: number; label: string }) {
  const { colors } = useTheme();
  const { path, modules } = useMemo(() => qrPath(value), [value]);
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${modules} ${modules}`}
      accessibilityLabel={label}
      accessibilityRole="image"
      testID="my-qr-image"
    >
      <Rect width={modules} height={modules} fill={colors.surface} />
      <Path d={path} fill={colors.ink} />
    </Svg>
  );
}
