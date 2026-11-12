// Состояния экрана (09 §1.4): пусто, ошибка, нет сети. Спокойный тон: рисунок
// «Рисунок» (или иконка в круге), короткий заголовок, одно действие.

import type { IllustrationName } from "@rasrochka/illustrations";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Illustration } from "./Illustration";
import { CloudOff, type LucideIcon, Wifi, WifiOff } from "./icons";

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
  /** Рисунок вместо знака в круге (цикл 12). */
  art?: IllustrationName;
  title: string;
  message?: string;
  action?: { title: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, art, title, message, action, style }: EmptyStateProps) {
  return (
    <View style={[{ alignItems: "center", gap: space.sm, paddingVertical: space.xl }, style]}>
      {art ? <Illustration name={art} float /> : <StateIcon icon={icon} />}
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
      <Illustration name="offline" />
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

export interface NetworkBannerProps {
  /**
   * offline — нет сети, показываем сохранённое; server — сервер не отвечает;
   * back — связь появилась (на пару секунд). Решает screenNetwork (@rasrochka/offline).
   */
  mode: "offline" | "server" | "back";
  /** Время данных на экране: «14:05». Нет — данных нет. */
  updatedAt?: string | null;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Плашка связи (цикл 13): те же слова и та же логика, что у кабинета
 * (t.network, screenNetwork). Экран под ней показывает сохранённое.
 */
export function NetworkBanner({ mode, updatedAt, onRetry, style }: NetworkBannerProps) {
  const { colors } = useTheme();
  const text =
    mode === "back"
      ? t.network.back
      : mode === "server"
        ? t.network.serverDown
        : updatedAt
          ? t.network.saved(updatedAt)
          : t.network.noData;
  return (
    <View
      role={mode === "back" ? "status" : "alert"}
      aria-live="polite"
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          padding: space.md,
          borderRadius: radius.md,
          backgroundColor: mode === "back" ? colors.brandSoft : colors.warningSoft,
        },
        style,
      ]}
    >
      <Icon
        icon={mode === "back" ? Wifi : mode === "server" ? CloudOff : WifiOff}
        color={mode === "back" ? colors.brandSoftInk : colors.warningInk}
      />
      <AppText
        variant="smallStrong"
        style={{ flex: 1, color: mode === "back" ? colors.brandSoftInk : colors.warningInk }}
      >
        {text}
      </AppText>
      {onRetry && mode === "server" ? (
        <Button title={t.network.retry} variant="soft" onPress={onRetry} />
      ) : null}
    </View>
  );
}
