// «Рассрочки» — главная покупателя (08 §1.2): карточка-итог «Осталось» и
// ближайший платёж (нажатие → договор с графиком), договоры; закрытые —
// свёрнутым разделом. Суммы — из API (выводимые поля договора). Оплат в
// приложении нет (D-097): платит покупатель в магазине, отмечает магазин.
//
// Цикл 12 (разбор А-1, А-2): при просрочке главный вопрос — «сколько заплатить
// сейчас». Вместо карточки «Осталось» — «К оплате сейчас» крупно с пилюлей
// «Просрочка · 40 дней», «Осталось всего» — тихой строкой. Договор на
// подтверждение — второй карточкой с тихой кнопкой.

import { QueryView } from "@rasrochka/app-shell";
import { CLIENT } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  ContractRow,
  DueNowCard,
  EmptyState,
  icons,
  LinkButton,
  NoticePlate,
  OverduePlate,
  Screen,
  ScreenHeader,
  StatusPill,
  SummaryCard,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contractsQuery, type MyContractRow, type MyContracts } from "@/api/queries";
import { day, rub } from "@/format";
import { useNobody } from "@/use-mine";

const H = t.buyer.home;
const CLOSED: readonly string[] = CLIENT.closedStatuses;

const NOTHING: MyContracts = {
  summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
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
          art="box"
          title={H.emptyTitle}
          message={howOpen ? H.howItWorksText : H.emptyText}
          {...(howOpen ? {} : { action: { title: H.howItWorks, onPress: () => setHowOpen(true) } })}
        />
      </View>
    );
  }

  const open = contracts.filter((c) => !CLOSED.includes(c.status));
  const closed = contracts.filter((c) => CLOSED.includes(c.status));
  // Плашка — на каждый договор с просрочкой, со своим магазином (разбор цикла 8,
  // Х-4): общая сумма одного магазина путала при двух магазинах.
  const overdue = open.filter((c) => c.overdueKop > 0);
  // Договор ждёт подтверждения этого человека (D-081) — первым, плашкой над итогом.
  const awaiting = contracts.find((c) => c.awaitsMe);
  const openContract = (id: string) => router.push(`/contract/${id}`);

  const awaitingPlate = awaiting ? (
    <NoticePlate
      title={t.buyer.confirm.awaitingTitle}
      text={t.buyer.confirm.awaitingText(awaiting.store.name)}
    >
      <Button
        title={t.buyer.confirm.open}
        variant="soft"
        onPress={() => router.push(`/contract/${awaiting.id}/confirm`)}
      />
    </NoticePlate>
  ) : null;

  if (overdue.length > 0) {
    const one = overdue.length === 1 ? (overdue[0] as MyContractRow) : null;
    const maxDays = Math.max(...overdue.map((c) => c.overdueDays));
    return (
      <View style={{ marginTop: space.lg, gap: space.xl }}>
        <DueNowCard
          label={H.dueNow}
          amountKop={BigInt(summary.overdueKop)}
          pill={
            <StatusPill
              status="overdue"
              label={t.buyer.overdue.pill(t.buyer.overdue.days(maxDays))}
            />
          }
          calm={t.buyer.overdue.calmLine}
          sub={`${H.remainingAll(rub(summary.remainingKop))} · ${
            one ? one.store.name : H.dueNowStores(overdue.length)
          }`}
          {...(one
            ? { action: { title: H.openContract, onPress: () => openContract(one.id) } }
            : {})}
        />
        {/* Несколько магазинов: у каждого свой долг (Х-4). */}
        {one
          ? null
          : overdue.map((c) => (
              <OverduePlate
                key={c.id}
                title={t.buyer.overdue.title(
                  rub(c.overdueKop),
                  t.buyer.overdue.days(c.overdueDays),
                )}
                calm={t.buyer.overdue.calm}
                text={t.buyer.overdue.inStore(c.store.name)}
              >
                <Button title={H.openContract} variant="soft" onPress={() => openContract(c.id)} />
              </OverduePlate>
            ))}
        {awaitingPlate}
        {renderLists()}
      </View>
    );
  }

  // Только договоры, которые ещё оформляются: сводки «Осталось 0 ₽ · Все оплачены» нет.
  const started = contracts.some((c) => c.status !== "awaiting_signature");
  return (
    <View style={{ marginTop: space.lg, gap: space.xl }}>
      {started ? (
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
                  onPress: () => openContract(summary.next?.contractId as string),
                },
              }
            : { note: H.allPaid })}
        />
      ) : null}
      {awaitingPlate}
      {renderLists()}
    </View>
  );

  function renderLists() {
    return (
      <>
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
      </>
    );
  }
}

/** «Ждёт подтверждения» — только пока ждут этого человека; подтвердил — оформляет магазин. */
function statusLabel(c: MyContractRow): string {
  return c.status === "awaiting_signature" && !c.awaitsMe
    ? t.buyer.contract.awaitingStore
    : t.contracts.status[c.status];
}

function Row({ c, first, onPress }: { c: MyContractRow; first: boolean; onPress: () => void }) {
  return (
    <ContractRow
      title={c.title ?? c.number}
      store={c.store.name}
      // Не действующий (ждёт подтверждения, закрыт) — пилюлей статуса (цикл 12).
      {...(c.status === "active"
        ? {}
        : {
            pill: <StatusPill kind="contract" status={c.status} label={statusLabel(c)} />,
            pillLabel: statusLabel(c),
          })}
      // У отменённого долга нет: сервер отдаёт 0 (0035, Р-16) — своей формулы здесь нет.
      remainingKop={BigInt(c.remainingKop)}
      {...(c.nextDueDate && c.nextDueKop !== null
        ? { next: { date: day(c.nextDueDate), amountKop: BigInt(c.nextDueKop) } }
        : {})}
      overdue={c.overdueKop > 0}
      separator={!first}
      onPress={onPress}
    />
  );
}
