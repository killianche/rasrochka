// График платежей договора (09 §7.2): оплаченные приглушены, ближайший
// выделен, просрочка — знак и текст, частичная оплата — суммой.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { ScheduleList, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { contractQuery } from "@/api/queries";
import { scheduleItems } from "@/ui/schedule";

export default function ScheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(contractQuery(id));
  return (
    <Screen testID="schedule">
      <ScreenHeader variant="detail" title={t.native.schedule.title} onBack={() => router.back()} />
      <QueryView query={query}>
        {(c) => <ScheduleList items={scheduleItems(c)} style={{ marginTop: space.lg }} />}
      </QueryView>
    </Screen>
  );
}
