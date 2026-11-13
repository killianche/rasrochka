// Рассрочки покупателя (08 §1.2; D-107): «Главная» — герой и плашки, вкладка
// «Рассрочки» — итог и карточки рассрочек. Суммы — из API (выводимые поля
// договора). Оплат в приложении нет (D-097): платит покупатель в магазине,
// отмечает магазин.
//
// Цикл 12 (разбор А-1, А-2): при просрочке главный вопрос — «сколько заплатить
// сейчас»: «К оплате сейчас» крупно с пилюлей дней, «Осталось всего» — тихо.
// Договор на подтверждение — карточкой с тихой кнопкой.
//
// 11.11.2026: без просрочки герой — ближайший платёж крупно (NextDueCard),
// в подвале — остаток по всем рассрочкам. Рассрочки — каждая своей карточкой
// InstallmentCard (товар, магазин, ближайший платёж, полоса оплаты).
//
// 12.11.2026 (этап 3 витрины, D-107): меню «Главная · Рассрочки · Товары ·
// Профиль» — герой остался на «Главной», список переехал во вкладку.

import { CLIENT, clientHref, dueState } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  Appear,
  AppText,
  Button,
  Card,
  DueNowCard,
  EmptyState,
  HeroChip,
  icons,
  LinkButton,
  Money,
  NextDueCard,
  OverduePlate,
  SectionTitle,
  StatusPill,
  SummaryCard,
} from "@rasrochka/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { MyContractRow, MyContracts } from "@/api/queries";
import { businessToday, day, rub } from "@/format";
import { GoodsPicture } from "@/ui/goods-picture";
import { Installment } from "@/ui/installment";

const H = t.buyer.home;
const CLOSED: readonly string[] = CLIENT.closedStatuses;

export const NOTHING: MyContracts = {
  summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
  contracts: [],
};

/**
 * part «home» — «Главная» (D-107): герой (ближайший платёж или «К оплате
 * сейчас»), плашки просрочки по магазинам и договор на подтверждение, без
 * списка рассрочек. part «list» — вкладка «Рассрочки»: итог «Осталось» и
 * рассрочки карточками, закрытые — свёрнутым разделом.
 */
export function Installments({ data, part }: { data: MyContracts; part: "home" | "list" }) {
  const router = useRouter();
  const [showClosed, setShowClosed] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const { summary, contracts } = data;
  const today = businessToday();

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
  const openContract = (id: string) => router.push(clientHref("contract", { id }));

  // Хотя бы один договор подписан: до этого итога «Осталось» нет.
  const started = contracts.some((c) => c.status !== "awaiting_signature");

  if (part === "list") {
    const active = open.filter((c) => c.status === "active").length;
    return (
      <View style={{ marginTop: space.sm, gap: space.md }}>
        {started && open.length > 0 ? (
          <Appear index={0}>
            <SummaryCard
              label={H.remaining}
              remainingKop={BigInt(summary.remainingKop)}
              note={active > 0 ? H.activeCount(active) : H.allPaid}
            />
          </Appear>
        ) : null}
        {renderLists(open)}
      </View>
    );
  }

  const awaitingPlate = awaiting ? (
    <Card style={{ gap: space.md }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        {/* Текст 200 %: плашка переносится внутри карточки, а не уходит за край. */}
        <View
          role="heading"
          aria-label={t.buyer.confirm.awaitingTitle}
          style={{ maxWidth: "100%", flexShrink: 1 }}
        >
          <StatusPill
            kind="contract"
            status="awaiting_signature"
            label={t.buyer.confirm.awaitingTitle}
          />
        </View>
        <Money kop={BigInt(awaiting.remainingKop)} variant="strong" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <GoodsPicture title={awaiting.title} photoUrl={awaiting.photoUrl} size="card" />
        <View style={{ flex: 1, gap: space.xxs / 2 }}>
          <AppText variant="bodyStrong">{awaiting.title ?? awaiting.number}</AppText>
          <AppText variant="small" tone="mute">
            {awaiting.store.name}
          </AppText>
        </View>
      </View>
      <Button
        title={t.buyer.confirm.open}
        onPress={() => router.push(clientHref("contract-confirm", { id: awaiting.id }))}
      />
    </Card>
  ) : null;

  if (overdue.length > 0) {
    const one = overdue.length === 1 ? (overdue[0] as MyContractRow) : null;
    const maxDays = Math.max(...overdue.map((c) => c.overdueDays));
    const days = t.buyer.overdue.days(maxDays);
    return (
      <View style={{ marginTop: space.sm, gap: space.md }}>
        <Appear index={0}>
          <DueNowCard
            label={H.dueNow}
            amountKop={BigInt(summary.overdueKop)}
            chip={<HeroChip tone="danger" icon={icons.TriangleAlert} label={days} />}
            chipLabel={t.buyer.overdue.pill(days)}
            calm={H.notGrow}
            footer={{
              label: one ? one.store.name : H.dueNowStores(overdue.length),
              value: H.remainingAll(rub(summary.remainingKop)),
            }}
            {...(one ? { onPress: () => openContract(one.id), pressHint: H.openContract } : {})}
          />
        </Appear>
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
        {awaitingPlate ? <Appear index={1}>{awaitingPlate}</Appear> : null}
      </View>
    );
  }

  // Только договоры, которые ещё оформляются: сводки «Осталось 0 ₽ · Все оплачены» нет.
  return (
    <View style={{ marginTop: space.sm, gap: space.md }}>
      {/* Герой (11.11.2026): главное — сколько и когда платить в ближайший раз,
          крупно и со сроком словом; остаток по всем — в подвале. */}
      {started && summary.next ? (
        <Appear index={0}>
          <NextDueCard
            label={H.next}
            amountKop={BigInt(summary.next.amountKop)}
            due={dueState(summary.next.date, today)}
            when={H.nextWhere(day(summary.next.date), summary.next.store)}
            footer={{
              label: H.remainingAllLabel,
              remainingKop: BigInt(summary.remainingKop),
              note: H.activeCount(open.filter((c) => c.status === "active").length),
            }}
            onPress={() => openContract(summary.next?.contractId as string)}
            pressHint={H.openContract}
          />
        </Appear>
      ) : started ? (
        <Appear index={0}>
          <SummaryCard
            label={H.remaining}
            remainingKop={BigInt(summary.remainingKop)}
            note={H.allPaid}
          />
        </Appear>
      ) : null}
      {awaitingPlate ? <Appear index={1}>{awaitingPlate}</Appear> : null}
    </View>
  );

  function renderLists(listed: MyContractRow[]) {
    return (
      <>
        {listed.length > 0 ? (
          <View style={{ marginTop: space.lg, gap: space.md }}>
            <Appear index={2}>
              <SectionTitle title={H.mine} count={listed.length} />
            </Appear>
            {/* Каждая рассрочка — карточкой (11.11.2026): товар, срок, полоса оплаты. */}
            {listed.map((c, i) => (
              <Installment
                key={c.id}
                c={c}
                today={today}
                index={3 + i}
                onPress={() =>
                  router.push(
                    clientHref(c.awaitsMe ? "contract-confirm" : "contract", { id: c.id }),
                  )
                }
              />
            ))}
          </View>
        ) : null}

        {closed.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <LinkButton
              title={H.closed(closed.length)}
              onPress={() => setShowClosed((v) => !v)}
              expanded={showClosed}
            />
            {showClosed
              ? closed.map((c, i) => (
                  <Installment
                    key={c.id}
                    c={c}
                    today={today}
                    index={i}
                    onPress={() => router.push(clientHref("contract", { id: c.id }))}
                  />
                ))
              : null}
          </View>
        ) : null}
      </>
    );
  }
}
