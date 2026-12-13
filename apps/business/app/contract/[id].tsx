// Договор у прилавка — отдельным экраном для тех, у кого нет приёма денег
// (касание строки «Сегодня» и «Найти»). У кассира тот же договор — вкладкой
// «Договор» на экране «Принять», без перехода (apps/business/app/accept/[id].tsx).
// Шапка клиента и тело — apps/business/src/contract-card.tsx. Данные — только с
// сетью: на телефон карточка не сохраняется; без сети — обычное «Нет сети»
// (QueryView).

import { QueryView } from "@rasrochka/app-shell";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { ContractBody } from "@/contract-card";
import { BusinessGate, useMe } from "@/gate";
import { contractQuery } from "@/queries";

export default function ContractRoute() {
  return (
    <BusinessGate>
      <ContractScreen />
    </BusinessGate>
  );
}

function ContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const router = useRouter();
  const query = useQuery(contractQuery(me, id));
  return (
    <Screen testID="biz-contract">
      <ScreenHeader
        variant="detail"
        title={t.business.contract.title}
        onBack={() => router.back()}
        {...(query.data ? { meta: query.data.number } : {})}
      />
      <QueryView query={query}>
        {(c) => (
          <View style={{ gap: space.lg, marginTop: space.sm }}>
            {c.items[0] ? (
              <AppText variant="title" role="heading">
                {c.items[0].name}
              </AppText>
            ) : null}
            <ContractBody
              key={c.id}
              c={c}
              onAccept={() => router.push(businessHref("accept", { id: c.id }))}
            />
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
