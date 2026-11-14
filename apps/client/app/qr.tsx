// «Мой QR» (E2.8, D-123; 08 §1.2): код для продавца. Код живёт
// CLIENT_QR.lifetimeSec и меняется сам за CLIENT_QR.refreshBeforeSec до конца;
// пока он действует, экран раз в CLIENT_QR.pollSec спрашивает, не отсканировал
// ли его магазин, — тогда ««Магазин» отсканировал ваш QR» и «Показать новый»;
// погасил другой вход — «Код больше не действует» (сам новый не берём).
// В коде нет ни имени, ни телефона: чужой магазин по нему ничего не узнает.
// Вход — строка в «Профиле».

import { QueryView } from "@rasrochka/app-shell";
import { CLIENT_QR } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  icons,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { issueMyQr, type MyQr, myQrStatusQuery } from "@/api/queries";
import { QrImage } from "@/qr/qr-image";

const Q = t.clientQr.buyer;

export default function MyQrScreen() {
  const router = useRouter();
  // Код берём запросом, а не кнопкой: загрузка, ошибка и «нет сети» — как у
  // любого экрана (QueryView). Сам не перезапрашивается: только по таймеру.
  const issued = useQuery({
    queryKey: ["me", "qr", "issue"],
    // Срок — от ответа сервера, а не по часам телефона: часы могут врать.
    queryFn: async () => {
      const qr = await issueMyQr();
      return { ...qr, deadline: Date.now() + qr.expiresInSec * 1000 };
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const { refetch } = issued;
  const refresh = useCallback(() => void refetch(), [refetch]);
  return (
    <Screen testID="my-qr">
      <ScreenHeader
        variant="detail"
        title={Q.title}
        backLabel={t.buyer.profile.title}
        onBack={() => router.back()}
      />
      <QueryView query={issued} rows={2}>
        {(qr) => (
          <Code
            qr={qr}
            refreshing={issued.isFetching}
            failed={issued.isError ? issued.error : null}
            onRefresh={refresh}
          />
        )}
      </QueryView>
    </Screen>
  );
}

function Code({
  qr,
  refreshing,
  failed,
  onRefresh,
}: {
  qr: MyQr & { deadline: number };
  refreshing: boolean;
  /** Новый код взять не удалось (лимит, нет сети) — показываем, сами не повторяем. */
  failed: Error | null;
  onRefresh: () => void;
}) {
  const { width } = useWindowDimensions();
  const status = useQuery(myQrStatusQuery(qr.id));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.ceil((qr.deadline - now) / 1000));
  const scanned = status.data?.status === "scanned" ? status.data : null;
  // Код погасил другой вход (тот же номер на втором телефоне) — сами не берём
  // новый: иначе два открытых экрана гасили бы коды друг друга по кругу.
  const gone = status.data?.status === "expired" && left > CLIENT_QR.refreshBeforeSec;
  // Сам меняем код перед концом срока — один раз на код; после скана или
  // ошибки — нет: покупатель видит, что случилось, и сам берёт новый.
  const due = left <= CLIENT_QR.refreshBeforeSec;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!due || scanned || gone || refreshing || failed || asked.current === qr.id) return;
    asked.current = qr.id;
    onRefresh();
  }, [due, scanned, gone, refreshing, failed, qr.id, onRefresh]);
  const stale = failed !== null && left === 0;

  const side = Math.min(width - space.xl * 2, size.phoneColumn / 2);
  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      {scanned || gone || stale ? (
        <Card>
          <EmptyState
            icon={scanned ? icons.BadgeCheck : icons.QrCode}
            title={scanned ? Q.scanned(scanned.store ?? "") : Q.gone}
            message={scanned ? Q.scannedHint : stale ? (failed?.message ?? "") : Q.goneHint}
            action={{ title: Q.again, onPress: onRefresh }}
          />
        </Card>
      ) : (
        <Card style={{ alignItems: "center", gap: space.md }}>
          <AppText variant="body" align="center">
            {Q.lead}
          </AppText>
          <QrImage value={qr.code} size={side} label={Q.a11y} />
          <AppText variant="small" tone="mute" align="center" testID="my-qr-left">
            {refreshing ? Q.refreshing : Q.expiresIn(left)}
          </AppText>
        </Card>
      )}
      <AppText variant="small" tone="mute" align="center">
        {Q.note}
      </AppText>
      {failed && !stale ? (
        <AppText tone="dangerInk" role="alert" align="center">
          {failed.message}
        </AppText>
      ) : null}
      {scanned || gone || stale ? null : (
        <Button variant="outline" title={Q.again} disabled={refreshing} onPress={onRefresh} />
      )}
    </View>
  );
}
