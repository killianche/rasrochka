// «Платежи» (08 §1.2): по всем магазинам — просроченные сверху, сегодня,
// ближайшие, история платежей, которые принял магазин (принятые и отменённые).
// Оплат в приложении нет (D-097): строка графика ведёт в договор.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  EmptyState,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { type MyPayments, paymentsQuery } from "@/api/queries";
import { businessToday, day, rub, rubSpoken } from "@/format";
import { PaymentRow } from "@/ui/payment-row";
import { useNobody } from "@/use-mine";

const F = t.buyer.feed;

export default function PaymentsScreen() {
  const nobody = useNobody();
  const query = useQuery({ ...paymentsQuery(), enabled: !nobody });
  return (
    <Screen testID="payments">
      <ScreenHeader title={F.title} />
      {nobody ? (
        <Feed data={{ due: [], history: [] }} />
      ) : (
        <QueryView query={query}>{(data) => <Feed data={data} />}</QueryView>
      )}
    </Screen>
  );
}

function Feed({ data }: { data: MyPayments }) {
  const router = useRouter();
  const today = businessToday();
  if (data.due.length === 0 && data.history.length === 0) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState icon={icons.Receipt} art="receipt" title={F.emptyTitle} message={F.emptyText} />
      </View>
    );
  }
  const groups = [
    { title: F.overdue, rows: data.due.filter((r) => r.dueDate < today) },
    { title: F.today, rows: data.due.filter((r) => r.dueDate === today) },
    { title: F.soon, rows: data.due.filter((r) => r.dueDate > today) },
  ].filter((g) => g.rows.length > 0);
  return (
    <View style={{ gap: space.xl, marginTop: space.lg }}>
      {groups.map((g) => (
        <View key={g.title}>
          <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
            {g.title}
          </AppText>
          {g.rows.map((r, i) => (
            <ListRow
              key={`${r.contractId}-${r.seq}`}
              title={rub(r.amountKop)}
              subtitle={`${day(r.dueDate)}\n${F.where(r.store, r.number)}`}
              trailing={
                r.dueDate < today ? (
                  <StatusPill status="overdue" label={t.native.status.overdue} />
                ) : undefined
              }
              accessibilityLabel={`${rubSpoken(r.amountKop)}, ${day(r.dueDate)}, ${F.where(r.store, r.number)}`}
              separator={i > 0}
              onPress={() => router.push(`/contract/${r.contractId}`)}
            />
          ))}
        </View>
      ))}
      {data.history.length > 0 ? (
        <View>
          <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
            {F.history}
          </AppText>
          {data.history.map((p, i) => (
            <PaymentRow key={p.id} p={p} separator={i > 0} where={F.where(p.store, p.number)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
