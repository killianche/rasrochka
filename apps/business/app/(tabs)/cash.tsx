// «Касса» у прилавка: сколько я принял сегодня (тот же /v1/org/cash, что в
// кабинете: кассир видит свою строку, владелец — всех) и что на этом телефоне
// ещё ждёт отправки или не принято сервером (OutboxSummary).
// Вид (редизайн 10.11.2026): итог дня — героем на материальной карточке, под
// ним — сколько платежей; сторно — отдельной строкой в подвале героя.
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  EmptyState,
  HeroChip,
  HeroLine,
  icons,
  MoneyHero,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { View } from "react-native";
import { useMe } from "@/gate";
import { useLivePollMs } from "@/live";
import { OutboxSummary } from "@/outbox-summary";
import { cashQuery } from "@/queries";

const K = t.cash;

export default function CashScreen() {
  return <Redirect href="/cash-day" />;
}

export function CashContent({ onBack }: { onBack?: () => void }) {
  const me = useMe();
  const query = useQuery({ ...cashQuery(me), refetchInterval: useLivePollMs() });
  return (
    <Screen testID="biz-cash">
      <ScreenHeader
        title={t.business.cash.title}
        {...(onBack ? ({ variant: "detail", onBack } as const) : {})}
      />
      <View style={{ gap: space.lg }}>
        <OutboxSummary />
        <QueryView query={query}>
          {(data) =>
            data.count === 0 && data.reversedCount === 0 ? (
              <EmptyState
                icon={icons.Wallet}
                art="calendar"
                title={K.emptyTitle}
                message={K.emptyText}
              />
            ) : (
              <View style={{ gap: space.md, marginTop: space.sm }}>
                {/* Одна сумма дня и под ней — сколько платежей (как «Касса» кабинета, цикл 13). */}
                <MoneyHero
                  label={K.total}
                  kop={BigInt(data.netKop)}
                  chip={<HeroChip label={K.payments(data.count)} />}
                  {...(data.reversedCount > 0
                    ? {
                        footer: (
                          <View style={{ gap: space.xxs }}>
                            <HeroLine icon={icons.Wallet}>
                              {K.accepted(K.payments(data.count), formatRub(BigInt(data.totalKop)))}
                            </HeroLine>
                            <HeroLine icon={icons.Undo2}>
                              {K.reversed(data.reversedCount, formatRub(BigInt(data.reversedKop)))}
                            </HeroLine>
                          </View>
                        ),
                      }
                    : {})}
                />
                {data.onlyOwn ? (
                  <AppText variant="small" tone="mute">
                    {K.onlyOwn}
                  </AppText>
                ) : null}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}
