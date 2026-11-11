// «Платежи» (08 §1.2): по всем магазинам — просроченные сверху, сегодня,
// ближайшие, история платежей, которые принял магазин (принятые и отменённые).
// Оплат в приложении нет (D-097): строка графика ведёт в договор.
// Вид (редизайн 10.11.2026, §5.3): сегмент «Ближайшие / История» вместо
// длинных разделов подряд; внутри — группы строк в карточках, у строки слева
// значок-плитка, справа один знак статуса; под суммой — товар, а не «магазин · номер».

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  Card,
  EmptyState,
  IconTile,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  SectionTitle,
  SegmentedControl,
  StatusText,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contractsQuery, type MyPayments, paymentsQuery } from "@/api/queries";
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
  return <FeedTabs data={data} groups={groups} today={today} />;
}

type Group = { title: string; rows: MyPayments["due"] };

function FeedTabs({ data, groups, today }: { data: MyPayments; groups: Group[]; today: string }) {
  const router = useRouter();
  // Под суммой — товар, а не «магазин · номер» (§5.3): названия берём из списка
  // рассрочек (он уже в кэше с главной); нет названия — магазин и номер, как раньше.
  const contracts = useQuery(contractsQuery());
  const titles = new Map(
    (contracts.data?.contracts ?? []).flatMap((c) => (c.title ? [[c.id, c.title] as const] : [])),
  );
  const what = (r: { contractId: string; store: string; number: string }) =>
    titles.get(r.contractId) ?? F.where(r.store, r.number);
  const [tab, setTab] = useState<"due" | "history">(data.due.length > 0 ? "due" : "history");
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      {data.due.length > 0 && data.history.length > 0 ? (
        <SegmentedControl
          label={F.title}
          items={[
            { value: "due", label: F.soon, count: data.due.length },
            { value: "history", label: F.history, count: data.history.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      ) : null}
      {tab === "due"
        ? groups.map((g) => (
            <View key={g.title} style={{ gap: space.md }}>
              {/* Одна группа «Ближайшие» под сегментом «Ближайшие» — без повтора заголовка. */}
              {groups.length > 1 || g.title !== F.soon ? (
                <SectionTitle
                  title={g.title}
                  count={g.rows.length}
                  {...(g.title === F.overdue ? { countTone: "danger" as const } : {})}
                />
              ) : null}
              <Card variant="list">
                {g.rows.map((r, i) => (
                  <ListRow
                    key={`${r.contractId}-${r.seq}`}
                    title={rub(r.amountKop)}
                    titleVariant="bodyStrong"
                    subtitle={`${day(r.dueDate)} · ${what(r)}`}
                    leading={
                      <IconTile
                        icon={r.dueDate < today ? icons.TriangleAlert : icons.CalendarDays}
                        {...(r.dueDate < today ? { tone: "danger" as const } : {})}
                      />
                    }
                    leadingWidth={size.avatar}
                    trailing={
                      r.dueDate < today ? (
                        <StatusText status="overdue" label={t.native.status.overdue} />
                      ) : undefined
                    }
                    trailingLabel={r.dueDate < today ? t.native.status.overdue : undefined}
                    accessibilityLabel={`${rubSpoken(r.amountKop)}, ${day(r.dueDate)}, ${F.where(r.store, r.number)}`}
                    separator={i > 0}
                    onPress={() => router.push(`/contract/${r.contractId}`)}
                  />
                ))}
              </Card>
            </View>
          ))
        : null}
      {tab === "history" && data.history.length > 0 ? (
        <View style={{ gap: space.md }}>
          {data.due.length === 0 ? (
            <SectionTitle title={F.history} count={data.history.length} />
          ) : null}
          <Card variant="list">
            {data.history.map((p, i) => (
              <PaymentRow key={p.id} p={p} separator={i > 0} where={what(p)} />
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );
}
