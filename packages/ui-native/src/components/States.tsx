// Состояния экрана (09 §1.4): пусто, ошибка, нет сети. Спокойный тон: иконка
// в круге, короткий заголовок, одно действие.

import type { IllustrationName } from "@rasrochka/illustrations";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Illustration } from "./Illustration";
import { CloudOff, type LucideIcon, WifiOff } from "./icons";

/** Иконка состояния в круге 56 на surface. */
function StateIcon({ icon }: { icon: LucideIcon }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size.initials,
        height: size.initials,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon icon={icon} tone="mute" />
    </View>
  );
}

export interface EmptyStateProps {
  icon: LucideIcon;
  /** Объёмная картинка вместо знака в круге (цикл 12). */
  art?: IllustrationName;
  title: string;
  message?: string;
  action?: { title: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, art, title, message, action, style }: EmptyStateProps) {
  return (
    <View style={[{ alignItems: "center", gap: space.sm, paddingVertical: space.xl }, style]}>
      {art ? <Illustration name={art} /> : <StateIcon icon={icon} />}
      <AppText variant="heading" align="center" style={{ marginTop: space.xs }}>
        {title}
      </AppText>
      {message ? (
        <AppText variant="small" tone="mute" align="center">
          {message}
        </AppText>
      ) : null}
      {action ? (
        <Button
          title={action.title}
          variant="soft"
          onPress={action.onPress}
          style={{ marginTop: space.sm }}
        />
      ) : null}
    </View>
  );
}

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryTitle?: string;
  style?: StyleProp<ViewStyle>;
}

export function ErrorState({
  title = t.native.loadError.title,
  message = t.native.loadError.text,
  onRetry,
  retryTitle = t.common.retry,
  style,
}: ErrorStateProps) {
  return (
    <View
      role="alert"
      style={[{ alignItems: "center", gap: space.sm, paddingVertical: space.xl }, style]}
    >
      <StateIcon icon={CloudOff} />
      <AppText variant="heading" align="center" style={{ marginTop: space.xs }}>
        {title}
      </AppText>
      <AppText variant="small" tone="mute" align="center">
        {message}
      </AppText>
      {onRetry ? (
        <Button
          title={retryTitle}
          variant="soft"
          onPress={onRetry}
          style={{ marginTop: space.sm }}
        />
      ) : null}
    </View>
  );
}

export interface OfflineBannerProps {
  /** Когда данные обновлялись: «сегодня в 10:14». */
  updatedAt?: string;
  style?: StyleProp<ViewStyle>;
}

/** Нет сети: экран показывает кэш и честно об этом говорит. */
export function OfflineBanner({ updatedAt, style }: OfflineBannerProps) {
  const { colors } = useTheme();
  return (
    <View
      role="alert"
      aria-live="polite"
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          padding: space.md,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
        },
        style,
      ]}
    >
      <Icon icon={WifiOff} tone="mute" />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{t.native.offline.title}</AppText>
        <AppText variant="small" tone="mute">
          {updatedAt ? t.native.offline.updatedAt(updatedAt) : t.native.offline.saved}
        </AppText>
      </View>
    </View>
  );
}
