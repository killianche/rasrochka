// Sheet — шторка (09 §4, §6): sheet, верхние углы 28, ручка grabber, под ней
// scrim. Выезжает снизу за 420 мс, затемнение — за 320 мс; при уменьшении
// движения появляется сразу. Глубина как у материальной карточки: тень в
// светлой теме, край 1 px в тёмной.
//
// Для выбора способа оплаты и фильтров в приложениях берём системный
// `formSheet` Expo Router (09 §8) и красим его SheetSurface; Sheet — для
// случаев, где системной шторки нет.

import { t } from "@rasrochka/texts";
import { material, motion, radius, size, space } from "@rasrochka/tokens";
import { type ReactNode, useEffect } from "react";
import {
  Modal,
  Pressable,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { X } from "./icons";
import { IconButton } from "./ScreenHeader";

export interface SheetSurfaceProps {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  /** Нижний отступ под полосу «домой». */
  bottomInset?: number;
  style?: StyleProp<ViewStyle>;
}

/** Панель шторки без затемнения: ручка, заголовок, «Закрыть», содержимое. */
export function SheetSurface({
  title,
  onClose,
  children,
  bottomInset = 0,
  style,
}: SheetSurfaceProps) {
  const { colors, scheme } = useTheme();
  const corners = { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl };
  return (
    <View
      role="dialog"
      aria-label={title}
      style={[
        {
          ...corners,
          backgroundColor: colors.sheet,
          paddingHorizontal: space.lg,
          paddingBottom: space.xxl + bottomInset,
        },
        scheme === "light" ? { boxShadow: material.sheetDepth.light } : null,
        style,
      ]}
    >
      <View
        aria-hidden
        style={{
          alignSelf: "center",
          width: size.grabberWidth,
          height: size.grabberHeight,
          marginTop: space.xs,
          borderRadius: radius.full,
          backgroundColor: colors.grabber,
        }}
      />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
          marginTop: space.xs,
        }}
      >
        <AppText variant="heading" role="heading" style={{ flexShrink: 1 }}>
          {title}
        </AppText>
        {onClose ? <IconButton icon={X} label={t.common.close} onPress={onClose} /> : null}
      </View>
      {children}
      {scheme === "dark" ? (
        <View
          aria-hidden
          style={[
            StyleSheet.absoluteFill,
            corners,
            {
              pointerEvents: "none",
              borderWidth: size.hairline,
              borderBottomWidth: 0,
              borderColor: material.edge,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Sheet({ visible, onClose, title, children }: SheetProps) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      {visible ? (
        <SheetContent onClose={onClose} title={title}>
          {children}
        </SheetContent>
      ) : null}
    </Modal>
  );
}

function SheetContent({ onClose, title, children }: Omit<SheetProps, "visible">) {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  const lift = useSharedValue(reduceMotion ? 0 : height);

  // biome-ignore lint/correctness/useExhaustiveDependencies: выезд один раз при открытии
  useEffect(() => {
    if (reduceMotion) return;
    shown.value = withTiming(1, { duration: motion.scrim, easing: EASE });
    lift.value = withDelay(motion.step, withTiming(0, { duration: motion.sheet, easing: EASE }));
  }, []);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.value }), [shown]);
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }), [lift]);

  return (
    <View style={{ flex: 1, justifyContent: "flex-end" }}>
      <Animated.View
        testID="sheet-scrim"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}
      >
        <Pressable
          role="button"
          aria-label={t.common.close}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View testID="sheet-panel" style={panelStyle}>
        <SheetSurface title={title} onClose={onClose} bottomInset={insets.bottom}>
          {children}
        </SheetSurface>
      </Animated.View>
    </View>
  );
}
