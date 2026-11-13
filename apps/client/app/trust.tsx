// «Мой рейтинг» (E2.2, D-117; 05 §4.1 п. 4, 08 §1.2): уровень крупно, баллы
// мелко, причины по строке, «Как менялся» и что видят магазины. Считает база
// (0062), слова и тон уровня — packages/views (ratingTierView). Вход — строка
// в «Профиле».

import { QueryView } from "@rasrochka/app-shell";
import { formatDate, t } from "@rasrochka/texts";
import { radius, size, space, toneColors } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  Details,
  ListRow,
  Screen,
  ScreenHeader,
  SectionTitle,
  useTheme,
} from "@rasrochka/ui-native";
import { ratingTierView } from "@rasrochka/views";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { type MyTrust, trustQuery } from "@/api/queries";

const B = t.rating.buyer;

function Hero({ trust }: { trust: MyTrust }) {
  const { colors } = useTheme();
  const view = ratingTierView(trust.tier);
  const tone = toneColors[view.tone];
  return (
    <Card style={{ alignItems: "center", gap: space.sm, paddingVertical: space.xl }}>
      <View
        aria-hidden
        style={{
          width: size.avatar * 2,
          height: size.avatar * 2,
          borderRadius: radius.full,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors[tone.soft],
        }}
      >
        <AppText variant="display" allowFontScaling={false} style={{ color: colors[tone.ink] }}>
          {trust.score ?? "—"}
        </AppText>
      </View>
      <AppText variant="title">{view.label}</AppText>
      {trust.score === null ? (
        <AppText variant="small" tone="mute" style={{ textAlign: "center" }}>
          {B.newLead}
        </AppText>
      ) : (
        <AppText variant="small" tone="mute">
          {B.score(trust.score)}
        </AppText>
      )}
    </Card>
  );
}

export default function TrustScreen() {
  const router = useRouter();
  const query = useQuery(trustQuery());
  return (
    <Screen testID="trust">
      <ScreenHeader
        variant="detail"
        title={B.title}
        backLabel={t.buyer.profile.title}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {(trust) => (
          <View style={{ gap: space.lg, marginTop: space.sm }}>
            <Hero trust={trust} />
            {trust.score !== null ? (
              <View style={{ gap: space.md }}>
                <SectionTitle title={B.why} />
                <Card variant="list">
                  {trust.reasons.map((r, i) => (
                    <ListRow key={r} separator={i > 0} title={r} />
                  ))}
                </Card>
              </View>
            ) : null}
            <View style={{ gap: space.md }}>
              <SectionTitle title={B.history} />
              {trust.history.length === 0 ? (
                <AppText variant="small" tone="mute" style={{ paddingHorizontal: space.xxs }}>
                  {B.historyEmpty}
                </AppText>
              ) : (
                <Card variant="list">
                  {trust.history.map((h, i) => (
                    <ListRow
                      key={`${h.at}-${i}`}
                      separator={i > 0}
                      title={ratingTierView(h.tier).label}
                      subtitle={formatDate(h.at)}
                      trailing={
                        h.score === null ? null : (
                          <AppText variant="bodyStrong" tone="mute">
                            {h.score}
                          </AppText>
                        )
                      }
                    />
                  ))}
                </Card>
              )}
            </View>
            <View style={{ gap: space.xs, paddingHorizontal: space.xxs }}>
              <AppText variant="label" tone="mute">
                {B.stores}
              </AppText>
              <AppText variant="small" tone="mute">
                {B.storesLead}
              </AppText>
            </View>
            <Details summary={B.fair}>
              <AppText variant="small" tone="mute">
                {B.fairLead}
              </AppText>
            </Details>
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
