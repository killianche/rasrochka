// График платежей договора — те же строки платежа, что в договоре и «Платежах»
// (ScheduleRows → PaymentLine): плитка даты, «Платёж 2 из 6», сумма и срок словом;
// принятый первый взнос — первой строкой.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { contractQuery } from "@/api/queries";
import { businessToday } from "@/format";
import { ScheduleRows } from "@/ui/payment-row";
import { downPaid } from "@/ui/schedule";

export default function ScheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="schedule">
      <ScreenHeader variant="detail" title={t.native.schedule.title} onBack={() => router.back()} />
      <QueryView query={query}>
        {(c) => (
          <View style={{ marginTop: space.lg }}>
            <ScheduleRows c={c} today={businessToday()} down={downPaid(c)} />
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
