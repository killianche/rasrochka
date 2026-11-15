// Блоки «Главной» покупателя (D-107, D-115 фаза 2). Порядок и наличие — в
// реестре окон: packages/rules/src/screens/client.ts, home.blocks. Здесь —
// как нарисован каждый блок и когда он виден.
//
// Цикл 12 (разбор А-1, А-2): при просрочке главный вопрос — «сколько заплатить
// сейчас»: «К оплате сейчас» крупно с пилюлей дней, «Осталось всего» — тихо.
// 11.11.2026: без просрочки герой — ближайший платёж крупно (NextDueCard), в
// подвале — остаток по всем рассрочкам. Договор на подтверждение — карточкой с
// тихой кнопкой. Платежи — только когда есть рассрочки.

import { QueryView } from "@rasrochka/app-shell";
import { goodsArt } from "@rasrochka/illustrations";
import {
  type BlockIdOf,
  type BlockImpls,
  CLIENT,
  type CLIENT_SCREENS,
  clientHref,
  dueState,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  Appear,
  AppText,
  Button,
  Card,
  DueNowCard,
  HeroChip,
  IconTile,
  icons,
  Money,
  NextDueCard,
  OverduePlate,
  SectionTitle,
  StatusPill,
  SummaryCard,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import type { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import {
  guaranteesQuery,
  lookupsQuery,
  type MyContractRow,
  type MyContracts,
  paymentsQuery,
} from "@/api/queries";
import { businessToday, day, rub } from "@/format";
import { GoodsPicture } from "@/ui/goods-picture";
import { PaymentsFeed } from "@/ui/payments-feed";

const H = t.buyer.home;
const CLOSED: readonly string[] = CLIENT.closedStatuses;

export type HomeBlock = BlockIdOf<typeof CLIENT_SCREENS.home>;

/** Что нужно блокам: договоры покупателя и переход в договор. */
export interface HomeContext {
  data: MyContracts;
  router: ReturnType<typeof useRouter>;
}

/** Общее для блоков «Главной» — считается один раз на экран. */
function facts({ data }: HomeContext) {
  const { contracts } = data;
  const open = contracts.filter((c) => !CLOSED.includes(c.status));
  return {
    open,
    // Плашка — на каждый договор с просрочкой, со своим магазином (разбор цикла 8,
    // Х-4): общая сумма одного магазина путала при двух магазинах.
    overdue: open.filter((c) => c.overdueKop > 0),
    // Договор ждёт подтверждения этого человека (D-081).
    awaiting: contracts.find((c) => c.awaitsMe),
    // Хотя бы один договор подписан: до этого итога «Осталось» нет.
    started: contracts.some((c) => c.status !== "awaiting_signature"),
  };
}

export const HOME_BLOCKS: BlockImpls<HomeBlock, HomeContext, ReactNode> = {
  // Сводка сверху: герой, плашки и договор на подтверждение — одной колонкой.
  summary: {
    render: (_ctx, { inner }) => (
      <View style={{ marginTop: space.sm, gap: space.md }}>{inner}</View>
    ),
  },
  hero: { rises: true, render: (ctx, { step }) => <Hero ctx={ctx} step={step} /> },
  // Несколько магазинов с просрочкой: у каждого свой долг (Х-4); один — в герое.
  "overdue-stores": {
    render: (ctx) => {
      const { overdue } = facts(ctx);
      if (overdue.length < 2) return null;
      const openContract = (id: string) => ctx.router.push(clientHref("contract", { id }));
      return overdue.map((c) => (
        <OverduePlate
          key={c.id}
          title={t.buyer.overdue.title(rub(c.overdueKop), t.buyer.overdue.days(c.overdueDays))}
          calm={t.buyer.overdue.calm}
          text={t.buyer.overdue.inStore(c.store.name)}
        >
          <Button title={H.openContract} variant="soft" onPress={() => openContract(c.id)} />
        </OverduePlate>
      ));
    },
  },
  awaiting: {
    rises: true,
    render: (ctx, { step }) => {
      const { awaiting } = facts(ctx);
      return awaiting ? (
        <Appear index={step}>
          <AwaitingPlate awaiting={awaiting} router={ctx.router} />
        </Appear>
      ) : null;
    },
  },
  // Магазин просит показать историю (E2.1, D-116): ответ — в окне «Запрос истории».
  lookups: {
    rises: true,
    render: (ctx, { step }) => <LookupsPlate router={ctx.router} step={step} />,
  },
  // Поручитель (E2.4, D-120): приглашение ждёт ответа; просрочка у того, за кого поручился.
  guarantees: {
    rises: true,
    render: (ctx, { step }) => <GuaranteesPlates router={ctx.router} step={step} />,
  },
  // Платежи — только когда есть рассрочки: иначе пустое состояние всё объясняет.
  payments: { render: (ctx) => (ctx.data.contracts.length > 0 ? <Payments /> : null) },
};

/**
 * Герой: при просрочке — «К оплате сейчас» с днями; иначе ближайший платёж;
 * всё оплачено — «Осталось»; договоры только оформляются — героя нет.
 */
function Hero({ ctx, step }: { ctx: HomeContext; step: number }) {
  const { summary } = ctx.data;
  const { open, overdue, started } = facts(ctx);
  const openContract = (id: string) => ctx.router.push(clientHref("contract", { id }));
  if (overdue.length > 0) {
    const one = overdue.length === 1 ? (overdue[0] as MyContractRow) : null;
    const maxDays = Math.max(...overdue.map((c) => c.overdueDays));
    const days = t.buyer.overdue.days(maxDays);
    return (
      <Appear index={step}>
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
    );
  }
  // Герой (11.11.2026): главное — сколько и когда платить в ближайший раз,
  // крупно и со сроком словом; остаток по всем — в подвале.
  if (started && summary.next) {
    const nextId = summary.next.contractId;
    // Рисунок товара этого платежа справа от суммы («Премиум», D-143).
    const art = goodsArt(open.find((c) => c.id === nextId)?.title);
    return (
      <Appear index={step}>
        <NextDueCard
          label={H.next}
          amountKop={BigInt(summary.next.amountKop)}
          due={dueState(summary.next.date, businessToday())}
          when={H.nextWhere(day(summary.next.date), summary.next.store)}
          footer={{
            label: H.remainingAllLabel,
            remainingKop: BigInt(summary.remainingKop),
            note: H.activeCount(open.filter((c) => c.status === "active").length),
          }}
          art={art}
          onPress={() => openContract(nextId)}
          pressHint={H.openContract}
        />
      </Appear>
    );
  }
  // Только договоры, которые ещё оформляются: сводки «Осталось 0 ₽ · Все оплачены» нет.
  return started ? (
    <Appear index={step}>
      <SummaryCard
        label={H.remaining}
        remainingKop={BigInt(summary.remainingKop)}
        note={H.allPaid}
      />
    </Appear>
  ) : null;
}

function AwaitingPlate({
  awaiting,
  router,
}: {
  awaiting: MyContractRow;
  router: HomeContext["router"];
}) {
  return (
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
  );
}

/** Запрос истории, который ждёт ответа: магазин и одна кнопка «Ответить». */
function LookupsPlate({ router, step }: { router: HomeContext["router"]; step: number }) {
  const query = useQuery({ ...lookupsQuery(), retry: false });
  const first = query.data?.pending[0];
  if (!first) return null;
  return (
    <Appear index={step}>
      <Card style={{ gap: space.md }} testID="lookup-plate">
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconTile icon={icons.UserSearch} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t.history.buyer.plate(first.store)}
          </AppText>
        </View>
        <Button
          title={t.history.buyer.open}
          onPress={() => router.push(clientHref("lookup", { id: first.id }))}
        />
      </Card>
    </Appear>
  );
}

/**
 * Своих рассрочек нет, а вопрос магазина или приглашение поручителем есть
 * (поручитель часто сам без рассрочек, D-120): плашки — над пустым состоянием.
 */
export function NoContractsPlates({ router }: { router: HomeContext["router"] }) {
  return (
    <View style={{ marginTop: space.sm, gap: space.md }}>
      <LookupsPlate router={router} step={0} />
      <GuaranteesPlates router={router} step={1} />
    </View>
  );
}

/**
 * Приглашение стать поручителем — одна карточка с «Посмотреть»; просрочка от
 * CONTRACTS.guarantorNotifyDays у того, за кого поручился, — по плашке на договор.
 */
function GuaranteesPlates({ router, step }: { router: HomeContext["router"]; step: number }) {
  const query = useQuery({ ...guaranteesQuery(), retry: false });
  const items = query.data?.items ?? [];
  const invite = items.find((g) => g.status === "invited");
  const alerts = items.filter((g) => g.alert);
  if (!invite && alerts.length === 0) return null;
  const G = t.guarantees.buyer;
  const open = (id: string) => router.push(clientHref("guarantee", { id }));
  return (
    <Appear index={step}>
      <View style={{ gap: space.md }}>
        {alerts.map((g) => (
          <OverduePlate
            key={g.contractId}
            title={G.alert(g.overdueDays)}
            calm={g.buyer}
            text={G.alertText(g.store)}
          >
            <Button title={G.alertOpen} variant="soft" onPress={() => open(g.contractId)} />
          </OverduePlate>
        ))}
        {invite ? (
          <Card style={{ gap: space.md }} testID="guarantee-plate">
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <IconTile icon={icons.Users} />
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                {G.plate(invite.buyer, invite.store)}
              </AppText>
            </View>
            <Button title={G.plateOpen} onPress={() => open(invite.contractId)} />
          </Card>
        ) : null}
      </View>
    </Appear>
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
