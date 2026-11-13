// «Главная» покупателя (D-107, макет cat-x-main; этап 3 витрины): ближайший
// платёж или «К оплате сейчас» героем, договор на подтверждение, ниже —
// платежи (ближайшие и история по месяцам). Списка рассрочек и заявок здесь
// нет: они во вкладке «Рассрочки». Оплат в приложении нет (D-097).
//
// Блоки и их порядок — реестр окон (packages/rules/src/screens/client.ts,
// home.blocks); код блоков — src/home/blocks.tsx.

import { QueryView } from "@rasrochka/app-shell";
import { CLIENT_SCREENS, renderBlocks } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Fragment, type ReactNode } from "react";
import { contractsQuery, type MyContracts } from "@/api/queries";
import { HOME_BLOCKS, NoContractsPlates } from "@/home/blocks";
import { NoInstallments } from "@/installments/views";
import { useNobody } from "@/use-mine";

export default function HomeScreen() {
  const nobody = useNobody();
  const query = useQuery({ ...contractsQuery(), enabled: !nobody });
  return (
    <Screen testID="home">
      <ScreenHeader title={t.buyer.tabs.home} />
      {nobody ? (
        <NoInstallments />
      ) : (
        <QueryView query={query}>{(data) => <Home data={data} />}</QueryView>
      )}
    </Screen>
  );
}

function Home({ data }: { data: MyContracts }) {
  const router = useRouter();
  if (data.contracts.length === 0) {
    return (
      <>
        <NoContractsPlates router={router} />
        <NoInstallments />
      </>
    );
  }
  return (
    <>
      {renderBlocks(
        CLIENT_SCREENS.home.blocks,
        HOME_BLOCKS,
        { data, router },
        (id, node: ReactNode) => (
          <Fragment key={id}>{node}</Fragment>
        ),
      )}
    </>
  );
}
