// Кнопка «Поделиться» (D-126) — обычная Button кита; после копирования —
// «Ссылка скопирована» на её месте на пару секунд. Нет ссылки — нет кнопки.
import { t } from "@rasrochka/texts";
import { Button, icons } from "@rasrochka/ui-native";
import { useEffect, useState } from "react";
import { shareLink } from "./share";

const S = t.buyer.share;
const COPIED_MS = 2_000;

export function ShareButton({
  url,
  message,
  name,
}: {
  url: string | null;
  message: string;
  name: string;
}) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [note]);
  if (url === null) return null;
  return (
    <Button
      title={note ?? S.button}
      variant="soft"
      icon={icons.Share2}
      accessibilityHint={S.buttonLabel(name)}
      onPress={() => {
        shareLink(message, url).then(
          (r) => setNote(r === "copied" ? S.copied : null),
          () => setNote(S.failed),
        );
      }}
    />
  );
}
