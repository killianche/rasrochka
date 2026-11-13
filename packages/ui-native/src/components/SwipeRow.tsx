// Карточка со свайпом влево (заявки покупателя, D-109; макеты cat-x-requests,
// cat-x-archive): под ней — кнопки действий на цветном фоне, по size.swipeAction.
// Жест — PanResponder из React Native: работает и на телефоне, и в веб-версии
// демо (там Reanimated — облегчённая подмена без жестов, metro/reanimated-web.js).
// Свайп — только дубль: кнопки скрыты от диктора и Tab, те же действия должны
// быть в «⋯» карточки (Apple HIG).

import { type ColorToken, motion, radius, size, space } from "@rasrochka/tokens";
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, Pressable, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { useTextScale, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import type { LucideIcon } from "./icons";

export interface SwipeAction {
  label: string;
  icon: LucideIcon;
  /** Фон кнопки; подпись и иконка — onBrand (белые). */
  color: ColorToken;
  onPress: () => void;
}

export interface SwipeRowProps {
  /** Пусто — карточка без свайпа. */
  actions: readonly SwipeAction[];
  children: ReactNode;
}

/** Сдвиг пальца, после которого жест — свайп, а не нажатие или прокрутка. */
const START = space.sm;
/** Клик браузера сразу после свайпа мышью — не нажатие на карточку. */
const CLICK_AFTER_DRAG_MS = 400;
/**
 * Веб: протяжка мышью не выделяет текст карточки, а на телефоне браузер сам
 * прокручивает только вверх-вниз (иначе диагональ отменяет свайп). В типах View
 * этих стилей нет.
 */
const WEB_DRAG =
  Platform.OS === "web" ? ({ userSelect: "none", touchAction: "pan-y" } as ViewStyle) : null;
/** Кнопка растёт с крупным шрифтом, но не шире полутора (как иконки, Icon.tsx). */
const WIDTH_SCALE_CAP = 1.5;
/** Сдвиг меньше — это тап по открытой карточке: она закрывается. */
const TAP = space.sm;

export function SwipeRow({ actions, children }: SwipeRowProps) {
  const { colors, reduceMotion } = useTheme();
  const button = size.swipeAction * Math.min(useTextScale(), WIDTH_SCALE_CAP);
  const width = actions.length * button;
  const x = useSharedValue(0);
  const rest = useRef(0);
  const releasedAt = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const card = useRef<ComponentRef<typeof View>>(null);
  const [shown, setShown] = useState(false);
  const hasActions = actions.length > 0;

  // Веб: мышь отпустили над той же карточкой — браузер шлёт клик, и карточка
  // открыла бы товар. Клик сразу после свайпа или тапа, закрывшего карточку,
  // гасим на пути к её кнопкам (react-native-web не передаёт onClickCapture —
  // слушаем узел сами).
  useEffect(() => {
    const node = card.current as unknown as HTMLElement | null;
    if (Platform.OS !== "web" || !node || !hasActions) return;
    const swallow = (e: MouseEvent) => {
      if (Date.now() - releasedAt.current > CLICK_AFTER_DRAG_MS) return;
      e.stopPropagation();
      e.preventDefault();
    };
    node.addEventListener("click", swallow, true);
    return () => node.removeEventListener("click", swallow, true);
  }, [hasActions]);

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  const pan = useMemo(() => {
    const show = () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = null;
      setShown(true);
    };
    const settle = (open: boolean) => {
      releasedAt.current = Date.now();
      rest.current = open ? -width : 0;
      x.value = reduceMotion
        ? rest.current
        : withTiming(rest.current, { duration: motion.swipe, easing: EASE });
      if (open) return show();
      // Цветной фон уходит, когда карточка доехала; новый свайп за это время таймер снимает.
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(
        () => {
          hideTimer.current = null;
          setShown(false);
        },
        reduceMotion ? 0 : motion.swipe,
      );
    };
    return PanResponder.create({
      // Открытая карточка забирает касание себе: тап закрывает её, а не открывает товар.
      onStartShouldSetPanResponderCapture: () => rest.current !== 0,
      onMoveShouldSetPanResponder: (_, g) =>
        width > 0 && Math.abs(g.dx) > START && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderGrant: show,
      onPanResponderMove: (_, g) => {
        x.value = Math.min(0, Math.max(-width, rest.current + g.dx));
      },
      onPanResponderRelease: (_, g) => {
        const tap = Math.abs(g.dx) < TAP && Math.abs(g.dy) < TAP;
        settle(!tap && rest.current + g.dx < -width / 2);
      },
      onPanResponderTerminate: () => settle(rest.current !== 0),
      onPanResponderTerminationRequest: () => false,
    });
  }, [width, reduceMotion, x]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }), [x]);
  const first = actions[0];

  const close = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    rest.current = 0;
    x.value = 0;
    setShown(false);
  };

  return (
    <View
      style={
        shown && first
          ? { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors[first.color] }
          : null
      }
    >
      {shown ? (
        <View
          aria-hidden
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, flexDirection: "row" }}
        >
          {actions.map((a) => (
            <Pressable
              key={a.label}
              testID={`swipe-${a.label}`}
              tabIndex={-1}
              onPress={() => {
                close();
                a.onPress();
              }}
              style={{
                width: button,
                backgroundColor: colors[a.color],
                alignItems: "center",
                justifyContent: "center",
                gap: space.xs,
              }}
            >
              <a.icon color={colors.onBrand} size={size.icon} strokeWidth={size.iconStroke} />
              <AppText variant="small" tone="onBrand">
                {a.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Animated.View testID="swipe-slide" style={slide} {...pan.panHandlers}>
        <View ref={card} style={hasActions ? WEB_DRAG : null}>
          {children}
        </View>
      </Animated.View>
    </View>
  );
}
