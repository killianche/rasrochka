// Вкладка «Рассрочки» покупателя (D-107, макеты cat-x-installs и
// cat-x-requests): переключатель «Рассрочки / Заявки». Рассрочки — итог и
// карточки (installments/views), заявки — живые и строка «Архив»
// (installments/requests). Ссылка `?part=requests` открывает сразу заявки.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { Screen, ScreenHeader, SegmentedControl } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { contractsQuery, myRequestsQuery } from "@/api/queries";
import { RequestsPart } from "@/installments/requests";
import { Installments, NOTHING } from "@/installments/views";
import { useNobody } from "@/use-mine";

const T = t.requests.tabs;
type Part = "installments" | "requests";

export default function InstallmentsTab() {
  const params = useLocalSearchParams<{ part?: string }>();
  const [part, setPart] = useState<Part>(params.part === "requests" ? "requests" : "installments");
  // Вкладка остаётся смонтированной под стеком: ссылка `?part=requests` после
  // «Заявка отправлена» должна переключить её и тогда.
  useEffect(() => {
    if (params.part === "requests") setPart("requests");
  }, [params.part]);
  const nobody = useNobody();
  const contracts = useQuery({ ...contractsQuery(), enabled: !nobody });
  const requests = useQuery({ ...myRequestsQuery(), enabled: !nobody });
  const live = requests.data?.items.filter((r) => !r.archived).length;
  return (
    <Screen testID="installments">
      <ScreenHeader title={t.buyer.tabs.installments} />
      <View style={{ marginTop: space.sm }}>
        <SegmentedControl
          label={T.label}
          items={[
            { value: "installments", label: T.installments },
            { value: "requests", label: T.requests, ...(live ? { count: live } : {}) },
          ]}
          value={part}
          onChange={setPart}
        />
      </View>
      {part === "installments" ? (
        nobody ? (
          <Installments data={NOTHING} part="list" />
        ) : (
          <QueryView query={contracts}>
            {(data) => <Installments data={data} part="list" />}
          </QueryView>
        )
      ) : nobody ? (
        <RequestsPart items={[]} />
      ) : (
        <QueryView query={requests}>{({ items }) => <RequestsPart items={items} />}</QueryView>
      )}
    </Screen>
  );
}
