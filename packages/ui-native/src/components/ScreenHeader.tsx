// ScreenHeader — шапка экрана (09 §8). Корень вкладки: заголовок `title` и
// круглое действие справа. Детальный экран: «‹ Назад» с подписью, короткий
// заголовок по центру и пометка справа («Шаг 3 из 5»).
// Отступ от чёлки шапка не ставит — его держит Screen (контракт в тестах).

import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Pressable, type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { ChevronLeft, type LucideIcon } from "./icons";

export interface IconButtonProps {
  icon: LucideIcon;
  /** Действие словами: «Уведомления», «Закрыть». */
  label: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Круглая кнопка-иконка 44 pt без фона, нажатие — surface-pressed. */
export function IconButton({ icon, label, onPress, style }: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <PressableScale
      role="button"
      aria-label={label}
      onPress={onPress}
      style={[{ flexShrink: 0 }, style]}
      faceStyle={(pressed) => ({
        width: size.touch,
        height: size.touch,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      <Icon icon={icon} />
    </PressableScale>
  );
}

export interface ScreenHeaderProps {
  title?: string;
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
        </AppText>
        {action ? (
          <IconButton {...action} style={{ marginLeft: "auto", marginRight: -space.sm }} />
        ) : null}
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
