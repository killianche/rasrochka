// Что ждёт отправки на этом телефоне (E2.2, раскадровка разбора цикла 13;
// редизайн 10.11.2026 — тонкая плашка над героем): песочные часы, «1 платёж
// ждёт отправки · 7 100 ₽» и круглая «Отправить сейчас» (с сетью);
// не принятые сервером — отдельно, с причиной и «Понятно» (владелец видит их в
// «Проверьте»). Пусто — ничего не рисуем.
import { useOnline } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  IconButton,
  IconTile,
  icons,
  LinkButton,
  NoticePlate,
} from "@rasrochka/ui-native";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useOutbox } from "./outbox";

const O = t.business.outbox;

export function OutboxSummary() {
  const { box, entries } = useOutbox();
  const online = useOnline();
  const client = useQueryClient();
  const [sending, setSending] = useState(false);
  const waiting = entries.filter((e) => e.status === "queued" || e.status === "sending");
  const failed = entries.filter((e) => e.status === "failed");
  if (waiting.length === 0 && failed.length === 0) return null;
  const sum = waiting.reduce((s, e) => s + e.amountKop, 0);
  return (
    <View style={{ gap: space.md }}>
      {waiting.length > 0 ? (
        <Card
          testID="outbox-pending"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
            paddingVertical: space.sm,
          }}
        >
          <IconTile icon={icons.Hourglass} tone="pending" />
          <AppText variant="smallStrong" numeric role="status" style={{ flex: 1 }}>
            {O.pending(waiting.length, formatRub(BigInt(sum)))}
          </AppText>
          {online ? (
            sending ? (
              <ActivityIndicator accessibilityLabel={O.sendNow} />
            ) : (
              <IconButton
                tone="brand"
                icon={icons.Send}
                label={O.sendNow}
                onPress={() => {
                  setSending(true);
                  void box
                    .flush()
                    .then(() => client.invalidateQueries({ queryKey: ["business"] }))
                    .finally(() => setSending(false));
                }}
              />
            )
          ) : null}
        </Card>
      ) : null}
      {failed.length > 0 ? (
        <NoticePlate tone="danger" title={O.failedTitle} text={O.failedText}>
          {failed.map((e) => (
            <View key={e.key} style={{ gap: space.xxs }}>
              <AppText variant="bodyStrong">
                {`${e.clientName} · ${e.number} · ${formatRub(BigInt(e.amountKop))}`}
              </AppText>
              <AppText variant="small" tone="dangerInk">
                {t.network.failed(e.reason?.message ?? "")}
              </AppText>
              <LinkButton title={O.dismiss} onPress={() => void box.dismiss(e.key)} />
            </View>
          ))}
        </NoticePlate>
      ) : null}
    </View>
  );
}
