// «Рассрочки» — главная покупателя (08 §1.2): карточка-итог «Осталось» и
// ближайший платёж (нажатие → «Как оплатить»), плашка просрочки, договоры;
// закрытые — свёрнутым разделом. Суммы — из API (выводимые поля договора).

import { CLIENT } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  ContractRow,
  EmptyState,
  icons,
  LinkButton,
  NoticePlate,
  OverduePlate,
  Screen,
  ScreenHeader,
  SummaryCard,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contractsQuery, type MyContractRow, type MyContracts } from "@/api/queries";
import { day, rub, rubSpoken } from "@/format";
import { QueryView } from "@/ui/query-view";
import { useNobody } from "@/use-mine";

const H = t.buyer.home;
const CLOSED: readonly string[] = CLIENT.closedStatuses;

const NOTHING: MyContracts = {
  summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, pendingKop: 0, next: null },
  contracts: [],
};

export default function InstallmentsScreen() {
  const nobody = useNobody();
  const query = useQuery({ ...contractsQuery(), enabled: !nobody });
  return (
    <Screen testID="installments">
      <ScreenHeader title={H.title} />
      {nobody ? (
        <Installments data={NOTHING} />
      ) : (
        <QueryView query={query}>{(data) => <Installments data={data} />}</QueryView>
      )}
    </Screen>
  );
}

function Installments({ data }: { data: MyContracts }) {
  const router = useRouter();
  const [showClosed, setShowClosed] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const { summary, contracts } = data;

  if (contracts.length === 0) {
    return (
      <View style={{ marginTop: space.xl }}>
        <EmptyState
          icon={icons.Inbox}
          title={H.emptyTitle}
          message={howOpen ? H.howItWorksText : H.emptyText}
          {...(howOpen ? {} : { action: { title: H.howItWorks, onPress: () => setHowOpen(true) } })}
        />
      </View>
    );
  }

  const open = contracts.filter((c) => !CLOSED.includes(c.status));
  const closed = contracts.filter((c) => CLOSED.includes(c.status));
  const overdue = open.find((c) => c.overdueKop > 0);
  // Договор ждёт подтверждения этого человека (D-081) — первым, плашкой над итогом.
  const awaiting = contracts.find((c) => c.awaitsMe);
  const pay = (id: string) => router.push(`/contract/${id}/pay`);

  return (
    <View style={{ marginTop: space.lg, gap: space.xl }}>
      <SummaryCard
        label={H.remaining}
        remainingKop={BigInt(summary.remainingKop)}
        {...(summary.next
          ? {
              next: {
                label: H.next,
                text: (summary.next.late ? H.lateAt : H.nextAt)(
                  day(summary.next.date),
                  rub(summary.next.amountKop),
                ),
                store: summary.next.store,
                accessibilityLabel: (summary.next.late ? H.lateLabel : H.nextLabel)(
                  day(summary.next.date),
                  rubSpoken(summary.next.amountKop),
                  summary.next.store,
                ),
                onPress: () => pay(summary.next?.contractId as string),
              },
            }
          : { note: H.allPaid })}
        {...(summary.pendingKop > 0 ? { pending: H.pending(rub(summary.pendingKop)) } : {})}
      />

      {awaiting ? (
        <NoticePlate
          title={t.buyer.confirm.awaitingTitle}
          text={t.buyer.confirm.awaitingText(awaiting.store.name)}
        >
          <Button
            title={t.buyer.confirm.open}
            onPress={() => router.push(`/contract/${awaiting.id}/confirm`)}
          />
        </NoticePlate>
      ) : null}

      {overdue ? (
        <OverduePlate
          title={t.buyer.overdue.title(
            rub(summary.overdueKop),
            t.buyer.overdue.days(summary.overdueDays),
          )}
          calm={t.buyer.overdue.calm}
          text={t.buyer.overdue.text}
        >
          <Button title={t.buyer.pay.title} onPress={() => pay(overdue.id)} />
        </OverduePlate>
      ) : null}

      {open.length > 0 ? (
        <View>
          <AppText variant="heading" role="heading" style={{ marginBottom: space.sm }}>
            {H.mine}
          </AppText>
          {open.map((c, i) => (
            <Row
              key={c.id}
              c={c}
              first={i === 0}
              onPress={() =>
                router.push(c.awaitsMe ? `/contract/${c.id}/confirm` : `/contract/${c.id}`)
              }
            />
          ))}
        </View>
      ) : null}

      {closed.length > 0 ? (
        <View>
          <LinkButton
            title={H.closed(closed.length)}
            onPress={() => setShowClosed((v) => !v)}
            expanded={showClosed}
          />
          {showClosed
            ? closed.map((c, i) => (
                <Row
                  key={c.id}
                  c={c}
                  first={i === 0}
                  onPress={() => router.push(`/contract/${c.id}`)}
                />
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

function Row({ c, first, onPress }: { c: MyContractRow; first: boolean; onPress: () => void }) {
  return (
    <ContractRow
      title={c.title ?? c.number}
      // Не действующий (ждёт подтверждения, закрыт) — статус рядом с магазином.
      store={
        c.status === "active" ? c.store.name : `${c.store.name} · ${t.contracts.status[c.status]}`
      }
      // У отменённого долга нет (М-1).
      remainingKop={c.status === "cancelled" ? 0n : BigInt(c.remainingKop)}
      {...(c.nextDueDate && c.nextDueKop !== null
        ? { next: { date: day(c.nextDueDate), amountKop: BigInt(c.nextDueKop) } }
        : {})}
      overdue={c.overdueKop > 0}
      separator={!first}
      onPress={onPress}
    />
  );
}
