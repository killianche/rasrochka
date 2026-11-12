// ScreenHeader — шапка экрана (09 §8). Корень вкладки: заголовок `title` и
// круглое действие справа. Детальный экран: «‹ Назад» с подписью, короткий
// заголовок по центру и пометка справа («Шаг 3 из 5»).
// Отступ от чёлки шапка не ставит — его держит Screen (контракт в тестах).

import { t } from "@rasrochka/texts";
import { fontFamily, radius, size, space } from "@rasrochka/tokens";
import { Pressable, type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { ChevronLeft, type LucideIcon } from "./icons";

export type IconButtonTone = "ghost" | "soft" | "brand" | "glass";

export interface IconButtonProps {
  icon: LucideIcon;
  /** Действие словами: «Уведомления», «Закрыть», «Позвонить в магазин». */
  label: string;
  onPress?: () => void;
  /**
   * Вид круга 44 (редизайн 10.11.2026, §2.6): `ghost` — без фона (шапка),
   * `soft` — surface2, `brand` — brand-soft (действие в строке: позвонить,
   * принять), `glass` — стекло на материальной карточке.
   */
  tone?: IconButtonTone;
  style?: StyleProp<ViewStyle>;
}

/** Цвет фона и значка круглой кнопки по виду. */
export function iconButtonLook(
  tone: IconButtonTone,
  colors: ReturnType<typeof useTheme>["colors"],
) {
  switch (tone) {
    case "soft":
      return { background: colors.surface2, pressed: colors.surfacePressed, ink: colors.ink };
    case "brand":
      return { background: colors.brandSoft, pressed: colors.badge, ink: colors.brandSoftInk };
    case "glass":
      return {
        background: colors.materialChip,
        pressed: colors.materialTrack,
        ink: colors.materialInk,
      };
    default:
      return { background: "transparent", pressed: colors.surfacePressed, ink: colors.ink };
  }
}

/** Круглая кнопка-иконка 44 pt (size.iconButton); нажатие — сжатие и тон нажатия. */
export function IconButton({ icon, label, onPress, tone = "ghost", style }: IconButtonProps) {
  const { colors } = useTheme();
  const look = iconButtonLook(tone, colors);
  return (
    <PressableScale
      role="button"
      aria-label={label}
      onPress={onPress}
      style={[{ flexShrink: 0 }, style]}
      faceStyle={(pressed) => ({
        width: size.iconButton,
        height: size.iconButton,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? look.pressed : look.background,
      })}
    >
      <Icon icon={icon} color={look.ink} size={size.iconMedium} />
    </PressableScale>
  );
}

/**
 * Тот же круг без своего нажатия — знак действия всей строки (строка «Принять»
 * нажимается целиком; второй кнопки внутри кнопки не бывает). С `label` —
 * залитая таблетка бренда «💳 Принять» (единственная залитая на экране).
 */
export function IconBadge({
  icon,
  tone = "brand",
  label,
}: {
  icon: LucideIcon;
  tone?: IconButtonTone;
  label?: string;
}) {
  const { colors } = useTheme();
  const look = iconButtonLook(tone, colors);
  if (label) {
    return (
      <View
        aria-hidden
        testID="icon-badge-label"
        style={{
          minHeight: size.iconButton - space.xs,
          paddingHorizontal: space.lg,
          borderRadius: radius.full,
          flexDirection: "row",
          alignItems: "center",
          gap: space.xs,
          backgroundColor: colors.brand,
          flexShrink: 0,
        }}
      >
        <Icon icon={icon} color={colors.onBrand} size={size.iconSmall} />
        <AppText variant="smallStrong" tone="onBrand">
          {label}
        </AppText>
      </View>
    );
  }
  return (
    <View
      aria-hidden
      style={{
        width: size.iconButton,
        height: size.iconButton,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: look.background,
        flexShrink: 0,
      }}
    >
      <Icon icon={icon} color={look.ink} size={size.iconMedium} />
    </View>
  );
}

export interface ScreenHeaderProps {
  title?: string;
  /** Вторая часть заголовка корня тоном mute: «Сегодня **10 ноября**». */
  titleMute?: string;
  variant?: "root" | "detail";
  /** Куда ведёт «назад»: «Рассрочки», «Клиенты». */
  backLabel?: string;
  onBack?: () => void;
  /** Пометка справа на детальном экране. */
  meta?: string;
  action?: IconButtonProps;
  style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({
  title,
  titleMute,
  variant = "root",
  backLabel = t.native.back,
  onBack,
  meta,
  action,
  style,
}: ScreenHeaderProps) {
  const large = useLargeTextLayout();
  if (variant === "root") {
    return (
      <View
        style={[
          {
            minHeight: size.listRow,
            flexDirection: "row",
            // Длинное слово заголовка при крупном шрифте не выталкивает действие за край.
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
          },
          style,
        ]}
      >
        <AppText variant="title" role="heading" style={{ flexShrink: 1 }}>
          {title}
          {titleMute ? (
            <AppText variant="title" tone="mute" style={{ fontFamily: fontFamily["500"] }}>
              {` ${titleMute}`}
            </AppText>
          ) : null}
        </AppText>
        {action ? <IconButton tone="soft" {...action} style={{ marginLeft: "auto" }} /> : null}
      </View>
    );
  }

  // Крупный шрифт или длинный заголовок («Правила и обработка данных», разбор
  // цикла 8): «Назад» и заголовок в одну строку не помещаются и налезают друг
  // на друга — заголовок уходит отдельной строкой под «Назад».
  if (large || (title?.length ?? 0) > DETAIL_INLINE_TITLE_MAX) {
    return (
      <View style={[{ gap: space.xs }, style]}>
        <BackButton label={backLabel} onBack={onBack} />
        {title ? (
          <AppText variant="bodyStrong" role="heading">
            {title}
          </AppText>
        ) : null}
        {meta ? (
          <AppText variant="small" tone="mute">
            {meta}
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={[
        { minHeight: size.touch, flexDirection: "row", alignItems: "center", gap: space.sm },
        style,
      ]}
    >
      <View style={{ flex: 1, alignItems: "flex-start" }}>
        <BackButton label={backLabel} onBack={onBack} />
      </View>
      {title ? (
        <AppText variant="bodyStrong" role="heading" align="center" style={{ flexShrink: 1 }}>
          {title}
        </AppText>
      ) : null}
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        {meta ? (
          <AppText variant="small" tone="mute" align="right">
            {meta}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** Сколько символов заголовка помещается по центру между «Назад» и правым краем на 390 pt. */
const DETAIL_INLINE_TITLE_MAX = 18;

function BackButton({ label, onBack }: { label: string; onBack?: () => void }) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onBack}
      style={({ pressed }) => ({
        minHeight: size.touch,
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: space.xxs,
        marginLeft: -space.sm,
        paddingRight: space.sm,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon icon={ChevronLeft} />
      <AppText>{label}</AppText>
    </Pressable>
  );
}
