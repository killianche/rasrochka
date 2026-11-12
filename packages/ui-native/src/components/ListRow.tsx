// ListRow — строка списка (09 §4; редизайн 10.11.2026, §2.1): с аватаром или
// картинкой слева — одной высоты 72 pt (size.row), без — от 52. Две строки
// максимум: название + сумма, один факт + статус; справа — одно круглое
// действие (`action`). С крупным шрифтом действие уходит под текст.
// Разделитель hairline сверху, у строк с фото — с отступом под фото.
// Нажатая строка — фон surface-pressed (09 §2.2) и сжатие; при уменьшении
// движения — только фон.
//
// Для читалки строка — один элемент с общей подписью: название, вторая строка
// и правая часть, суммы — словами. Если правая часть — элемент (Money, чип), её
// текст передаётся в `trailingLabel` / `trailingSubLabel`. Кнопка внутри строки
// (чип «Позвонить») дублируется в `actions`: на iOS дети элемента доступности
// недоступны VoiceOver, а действия строки — доступны.
//
// При крупном шрифте название переносится, а сумма остаётся целой справа.

import { radius, size, space, type TypeToken } from "@rasrochka/tokens";
import { type ReactNode, useEffect } from "react";
import {
  type AccessibilityActionEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { speakable } from "../rasrochka/speech";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { AppText, type TextTone } from "./AppText";
import { DownMark } from "./DownMark";

export interface ListRowProps {
  title: string;
  /** Строка первого взноса (D-103): сиреневый кошелёк перед названием и название цветом `downInk`. */
  down?: boolean;
  /** Начертание названия: в списках людей имя — жирным (по умолчанию body). */
  titleVariant?: TypeToken;
  /** Цвет названия: впереди в графике — `mute` (по умолчанию ink). */
  titleTone?: TextTone;
  /** Вторая строка слева: магазин, дата, телефон. */
  subtitle?: ReactNode;
  /** Справа в первой строке: обычно сумма. */
  trailing?: ReactNode;
  /** Справа во второй строке: следующий платёж, статус. */
  trailingSub?: ReactNode;
  /** Текст правой части для читалки, если `trailing` — элемент («7 100 ₽»). */
  trailingLabel?: string;
  /** Текст `trailingSub` для читалки, если это элемент. */
  trailingSubLabel?: string;
  /** Кнопки внутри строки — как действия читалки (VoiceOver: смахнуть вверх/вниз). */
  actions?: readonly RowAction[];
  /** Фото товара, инициалы или иконка. */
  leading?: ReactNode;
  /** Справа за суммой: круглая кнопка-иконка, «Принять» или знак действия строки. */
  action?: ReactNode;
  /** Ширина `leading` — для отступа разделителя (по умолчанию фото 48). */
  leadingWidth?: number;
  separator?: boolean;
  onPress?: () => void;
  /** Подпись строки целиком для читалки — вместо собранной автоматически. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export interface RowAction {
  name: string;
  label: string;
  onPress: () => void;
}

/** Часть подписи: строка как есть (суммы словами), элемент — только через *Label. */
function part(node: ReactNode, label: string | undefined): string | null {
  if (label) return speakable(label);
  return typeof node === "string" ? speakable(node) : null;
}

export function ListRow({
  title,
  down = false,
  titleVariant = "body",
  titleTone = "ink",
  subtitle,
  trailing,
  trailingSub,
  trailingLabel,
  trailingSubLabel,
  actions,
  leading,
  action,
  leadingWidth = size.photo,
  separator = false,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
}: ListRowProps) {
  const { colors } = useTheme();
  const large = useLargeTextLayout();
  const label =
    accessibilityLabel ??
    [
      title,
      part(subtitle, undefined),
      part(trailing, trailingLabel),
      part(trailingSub, trailingSubLabel),
    ]
      .filter(Boolean)
      .join(", ");

  const unlabelled =
    !accessibilityLabel &&
    ((isElement(trailing) && !trailingLabel) || (isElement(trailingSub) && !trailingSubLabel));
  useEffect(() => {
    if (__DEV__ && unlabelled) {
      console.warn(
        `ListRow «${title}»: правая часть — элемент; передайте trailingLabel/trailingSubLabel или accessibilityLabel, иначе читалка её не услышит`,
      );
    }
  }, [unlabelled, title]);

  const a11yActions = actions?.length
    ? {
        accessibilityActions: actions.map(({ name, label: actionLabel }) => ({
          name,
          label: actionLabel,
        })),
        onAccessibilityAction: (event: AccessibilityActionEvent) =>
          actions.find((a) => a.name === event.nativeEvent.actionName)?.onPress(),
      }
    : null;

  const content = (
    <>
      {separator ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            right: space.sm,
            left: space.sm + (leading ? leadingWidth + space.md : 0),
            height: size.hairline,
            backgroundColor: colors.hairline,
          }}
        />
      ) : null}
      {leading}
      <View style={{ flex: 1, minWidth: large && action ? "60%" : 0 }}>
        <Line wrap={large}>
          {down ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.xxs,
                flexShrink: 1,
                flexGrow: 1,
              }}
            >
              <DownMark />
              <AppText variant={titleVariant} tone="downInk" style={{ flexShrink: 1 }}>
                {title}
              </AppText>
            </View>
          ) : (
            <AppText variant={titleVariant} tone={titleTone} style={{ flexShrink: 1, flexGrow: 1 }}>
              {title}
            </AppText>
          )}
          {trailing ? (
            <View style={styles.trailing}>
              {/* Строка — текстом кита (шрифт, тема, крупный шрифт), а не голым Text. */}
              {typeof trailing === "string" ? <AppText numeric>{trailing}</AppText> : trailing}
            </View>
          ) : null}
        </Line>
        {subtitle !== undefined || trailingSub !== undefined ? (
          <Line wrap={large}>
            {typeof subtitle === "string" ? (
              <AppText variant="small" tone="mute" style={{ flexShrink: 1, flexGrow: 1 }}>
                {subtitle}
              </AppText>
            ) : (
              <View style={{ flexShrink: 1, flexGrow: 1 }}>{subtitle}</View>
            )}
            {trailingSub ? <View style={styles.trailing}>{trailingSub}</View> : null}
          </Line>
        ) : null}
      </View>
      {action ? <View style={{ flexShrink: 0, marginLeft: "auto" }}>{action}</View> : null}
    </>
  );

  // Фон нажатия выходит на 8 pt за текст, а отступ внутри это компенсирует:
  // содержимое стоит на своей сетке.
  const face: ViewStyle = {
    minHeight: leading ? size.row : size.listRow,
    flexWrap: large && action ? "wrap" : "nowrap",
    rowGap: space.sm,
    paddingVertical: leading ? space.md - space.xxs : space.md,
    paddingHorizontal: space.sm,
    marginHorizontal: -space.sm,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  };

  if (!onPress) {
    return (
      <View accessible aria-label={label} {...a11yActions} style={[face, style]}>
        {content}
      </View>
    );
  }

  return (
    <PressableScale
      role="button"
      aria-label={label}
      accessibilityHint={accessibilityHint}
      {...a11yActions}
      onPress={onPress}
      style={style}
      faceTestID="list-row-face"
      faceStyle={(pressed) => [face, pressed ? { backgroundColor: colors.surfacePressed } : null]}
    >
      {content}
    </PressableScale>
  );
}

function isElement(node: ReactNode): boolean {
  return node !== null && node !== undefined && typeof node === "object";
}

/**
 * Строка «слева — справа»: слева переносится текст, справа сумма целиком. При
 * крупном шрифте правая часть уходит на следующую строку и прижимается вправо —
 * сумма не режется и не наезжает на название.
 */
function Line({ children, wrap }: { children: ReactNode; wrap: boolean }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: wrap ? "wrap" : "nowrap",
        alignItems: "baseline",
        columnGap: space.xs,
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  trailing: { flexShrink: 0, marginLeft: "auto", maxWidth: "100%" },
});
