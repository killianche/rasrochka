// «Рассрочки» — главная покупателя (08 §1.2): карточка-итог «Осталось» и
// ближайший платёж (нажатие → «Как оплатить»), договоры; закрытые — свёрнутым
// разделом. Суммы — из API (выводимые поля договора).
//
// Цикл 12 (разбор А-1, А-2): при просрочке главный вопрос — «сколько заплатить
// сейчас». Вместо карточки «Осталось» — «К оплате сейчас» крупно с пилюлей
// «Просрочка · 40 дней», одна главная кнопка «Как оплатить», «Мне сейчас трудно
// платить» — тихой ссылкой, «Осталось всего» — тихой строкой. Договор на
// подтверждение — второй карточкой с тихой кнопкой: залитая кнопка на экране одна.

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
  // Х-4): общая сумма и реквизиты одного магазина путали при двух магазинах.
  const overdue = open.filter((c) => c.overdueKop > 0);
  // Договор ждёт подтверждения этого человека (D-081) — первым, плашкой над итогом.
  const awaiting = contracts.find((c) => c.awaitsMe);
  const pay = (id: string) => router.push(`/contract/${id}/pay`);

  const awaitingPlate = awaiting ? (
    <NoticePlate
      title={t.buyer.confirm.awaitingTitle}
      text={t.buyer.confirm.awaitingText(awaiting.store.name)}
    >
      {/* Тихая кнопка: залитая на экране одна — оплата (разбор А-2). */}
      <Button
        title={t.buyer.confirm.open}
        variant="soft"
        onPress={() => router.push(`/contract/${awaiting.id}/confirm`)}
      />
    </NoticePlate>
  ) : null;

  // «Мне сейчас трудно платить» (E1.10) — тише главного действия. Заявление уже
  // у магазина (Х-12) — так и сказано; подать нельзя по другой причине — ничего.
  const hardship = (c: MyContractRow) =>
    c.hardshipBlock === null ? (
      <LinkButton
        title={t.hardship.buyer.button}
        onPress={() => router.push(`/contract/${c.id}/hardship`)}
        style={{ alignSelf: "center" }}
      />
    ) : c.hardshipBlock === "open" ? (
      <AppText variant="small" tone="mute" align="center">
        {t.hardship.buyer.homeOpen}
      </AppText>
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
          {...(one ? { action: { title: t.buyer.pay.title, onPress: () => pay(one.id) } } : {})}
          quiet={one ? hardship(one) : null}
        />
        {/* Несколько магазинов: у каждого свой долг и свои реквизиты (Х-4). */}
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
                <Button title={t.buyer.pay.title} variant="soft" onPress={() => pay(c.id)} />
                {hardship(c)}
              </OverduePlate>
            ))}
        {summary.pendingKop > 0 ? (
          <AppText variant="small" tone="mute">
            {H.pending(rub(summary.pendingKop))}
          </AppText>
        ) : null}
        {awaitingPlate}
        {renderLists()}
      </View>
    );
  }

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

function Row({ c, first, onPress }: { c: MyContractRow; first: boolean; onPress: () => void }) {
  return (
    <ContractRow
      title={c.title ?? c.number}
      store={c.store.name}
      // Не действующий (ждёт подтверждения, закрыт) — пилюлей статуса (цикл 12).
      {...(c.status === "active"
        ? {}
        : {
            pill: <StatusPill kind="contract" status={c.status} />,
            pillLabel: t.contracts.status[c.status],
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
