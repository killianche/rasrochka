// «Главная» покупателя (D-107, макет cat-x-main; этап 3 витрины): ближайший
// платёж или «К оплате сейчас» героем, договор на подтверждение, ниже —
// платежи (ближайшие и история по месяцам). Списка рассрочек и заявок здесь
// нет: они во вкладке «Рассрочки». Оплат в приложении нет (D-097).

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { Screen, ScreenHeader, SectionTitle } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { contractsQuery, type MyContracts, paymentsQuery } from "@/api/queries";
import { Installments, NOTHING } from "@/installments/views";
import { PaymentsFeed } from "@/ui/payments-feed";
import { useNobody } from "@/use-mine";

export default function HomeScreen() {
  const nobody = useNobody();
  const query = useQuery({ ...contractsQuery(), enabled: !nobody });
  return (
    <Screen testID="home">
      <ScreenHeader title={t.buyer.tabs.home} />
      {nobody ? (
        <Installments data={NOTHING} part="home" />
      ) : (
        <QueryView query={query}>{(data) => <Home data={data} />}</QueryView>
      )}
    </Screen>
  );
}

function Home({ data }: { data: MyContracts }) {
  return (
    <>
      <Installments data={data} part="home" />
      {/* Платежи — только когда есть рассрочки: иначе пустое состояние выше всё объясняет. */}
      {data.contracts.length > 0 ? <Payments /> : null}
    </>
  );
}

function Payments() {
  const query = useQuery(paymentsQuery());
  return (
    <View style={{ gap: space.md, marginTop: space.xl }} testID="payments">
      <SectionTitle title={t.buyer.feed.title} />
      <QueryView query={query}>{(data) => <PaymentsFeed data={data} />}</QueryView>
    </View>
  );
}
