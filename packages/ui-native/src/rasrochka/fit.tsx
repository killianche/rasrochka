// Главная сумма в одну строку (09 §3): при крупном шрифте и узком экране она не
// переносится («84 968 / ₽»), а ужимается. На iOS и Android это делает сама
// система (`adjustsFontSizeToFit`), но у каждого слоя по-своему: у счётчика
// «12 345 ₽» ужался бы меньше итога, и цифры прыгали бы в размере. Поэтому
// масштаб считается один раз — по ширине итога и ширине строки — и отдаётся
// обоим слоям; системное ужатие остаётся страховкой. В вебе (снимки) только
// этот расчёт и работает.

import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";

/** Меньше половины размера главная сумма не ужимается. */
export const MIN_FIT_SCALE = 0.5;

/** Свойства Text для однострочной суммы с ужатием. */
export const FIT_TEXT_PROPS = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: MIN_FIT_SCALE,
} as const;

/** Масштаб, при котором текст ширины `natural` помещается в строку ширины `box`. */
export function fitScale(box: number, natural: number, min = MIN_FIT_SCALE): number {
  if (box <= 0 || natural <= box) return 1;
  // 1 pt запаса: дробные ширины округляются по-разному на платформах.
  return Math.max(min, (box - 1) / natural);
}

export function useFit() {
  const [box, setBox] = useState(0);
  const [natural, setNatural] = useState(0);
  return {
    scale: fitScale(box, natural),
    onBoxLayout: (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout.width),
    onNaturalLayout: (event: LayoutChangeEvent) => setNatural(event.nativeEvent.layout.width),
  };
}

/** Невидимая копия текста без ограничения ширины: её ширина — «естественная». */
export function Measure({
  onLayout,
  children,
}: {
  onLayout: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  return (
    <View aria-hidden style={styles.clip}>
      <View style={styles.room}>
        <View onLayout={onLayout}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: "absolute",
    width: 0,
    height: 0,
    overflow: "hidden",
    opacity: 0,
    pointerEvents: "none",
  },
  // Техническая ширина «без предела»: шире любого экрана.
  room: { width: 10000, alignItems: "flex-start" },
});
