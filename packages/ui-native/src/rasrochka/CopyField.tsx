// CopyField — реквизит в «Как оплатить»: подпись, значение крупно и кнопка
// «Скопировать». Скопировали — кнопка на две секунды говорит «Скопировано»
// (и диктор тоже). Сам буфер обмена — у приложения (onCopy): UI-кит не
// зависит от модулей устройства.

import { space } from "@rasrochka/tokens";
import { useEffect, useState } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Button } from "../components/Button";
import { Check, Copy } from "../components/icons";

export interface CopyFieldProps {
  label: string;
  value: string;
  /** Что под значением: банк и получатель. */
  hint?: string;
  copyTitle: string;
  copiedTitle: string;
  /** «Скопировать: номер для перевода». */
  copyAccessibilityLabel: string;
  onCopy: (value: string) => void | Promise<void>;
  style?: StyleProp<ViewStyle>;
}

const COPIED_MS = 2000;

export function CopyField({
  label,
  value,
  hint,
  copyTitle,
  copiedTitle,
  copyAccessibilityLabel,
  onCopy,
  style,
}: CopyFieldProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <View style={[{ gap: space.xs }, style]}>
      <AppText variant="small" tone="mute">
        {label}
      </AppText>
      <AppText variant="bodyStrong" numeric selectable>
        {value}
      </AppText>
      {hint ? (
        <AppText variant="small" tone="mute">
          {hint}
        </AppText>
      ) : null}
      <Button
        title={copied ? copiedTitle : copyTitle}
        variant="soft"
        icon={copied ? Check : Copy}
        accessibilityHint={copyAccessibilityLabel}
        onPress={async () => {
          await onCopy(value);
          setCopied(true);
        }}
        style={{ alignSelf: "flex-start", marginTop: space.xs }}
      />
    </View>
  );
}
