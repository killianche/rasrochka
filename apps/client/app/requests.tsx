// «Мои заявки» (D-105, D-107): отправленные заявки — товар, магазин, дата,
// удобный срок и взнос, WhatsApp и «Позвонить». Статусов нет: магазин
// связывается сам. Пока экран открывается из «Профиля»; этап 3 плана
// витрины перенесёт список во вкладку «Рассрочки» (переключатель «Рассрочки /
// Заявки») и добавит архив, «⋯» и отмену (D-108, D-109).

import { QueryView } from "@rasrochka/app-shell";
import { whatsappUrl } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  EmptyState,
  IconButton,
  icons,
  ProductPhoto,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { type MyRequest, myRequestsQuery } from "@/api/queries";
import { photoSource } from "@/photo";
import { wishText } from "@/requests";

const M = t.requests.mine;

export default function MyRequestsScreen() {
  const router = useRouter();
  const query = useQuery(myRequestsQuery());
  return (
    <Screen testID="my-requests">
      <ScreenHeader
        variant="detail"
        title={M.title}
        backLabel={M.back}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ items }) =>
          items.length === 0 ? (
            <View style={{ marginTop: space.xl }}>
              <EmptyState icon={icons.Inbox} title={M.emptyTitle} message={M.emptyText} />
            </View>
          ) : (
            <View style={{ gap: space.sm, marginTop: space.sm }}>
              {items.map((r) => (
                <RequestCard key={r.id} r={r} />
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}

/** Дата заявки: «12 ноября» (день по UTC-времени с сервера — в часовом поясе телефона). */
function dayOf(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return formatDayMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
}

function RequestCard({ r }: { r: MyRequest }) {
  const router = useRouter();
  const mark = r.cancelledAt ? M.cancelled : r.archived ? M.archived : null;
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      {/* Подписи нет: диктор читает все строки — товар, магазин, дату, срок, взнос и пометку. */}
      <Pressable
        role="link"
        onPress={() => router.push(`/product/${r.productId}`)}
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.md }}
      >
        <ProductPhoto source={photoSource(r.photoUrl)} title={r.title} />
        <View style={{ flex: 1, gap: space.xxs }}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {r.title}
          </AppText>
          <AppText variant="small" tone="mute">
            {M.meta(r.store.name, dayOf(r.createdAt))}
          </AppText>
          <AppText variant="small" tone="mute">
            {mark ? `${wishText(r)} · ${mark}` : wishText(r)}
          </AppText>
        </View>
      </Pressable>
      {r.store.whatsapp ? (
        <IconButton
          icon={icons.MessageCircle}
          label={M.whatsappLabel(r.store.name)}
          tone="brand"
          onPress={() => void Linking.openURL(whatsappUrl(r.store.whatsapp ?? ""))}
        />
      ) : null}
      {r.store.phone ? (
        <IconButton
          icon={icons.Phone}
          label={M.callLabel(r.store.name)}
          tone="soft"
          onPress={() => void Linking.openURL(`tel:${r.store.phone}`)}
        />
      ) : null}
    </Card>
  );
}
